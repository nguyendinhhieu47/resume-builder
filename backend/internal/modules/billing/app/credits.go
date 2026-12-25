package app

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const (
	// holdAttempts bounds how often Hold decides again when other requests
	// take the rest of a budget in between.
	holdAttempts = 3
	// settleTimeout bounds a settlement, which no longer ends with its caller.
	settleTimeout = 5 * time.Second
	// staleBatch is how many lost requests one run returns.
	staleBatch = 500
)

// errBudgetMoved undoes a hold whose reservation no longer fits.
var errBudgetMoved = errors.New("the budget changed while the credit was taken")

// Hold takes one credit for a request to EzCV AI and counts its worst cost
// against the month. The request must be settled, whatever becomes of it.
func (s *Service) Hold(ctx context.Context, userID uuid.UUID, feature domain.Feature) (uuid.UUID, error) {
	access, err := s.access(ctx, userID)
	if err != nil {
		return uuid.Nil, err
	}
	if refusal := access.Refusal(); refusal != nil {
		return uuid.Nil, refusal
	}
	now := s.now()
	for range holdAttempts {
		id, err := s.tryHold(ctx, userID, feature, access, now)
		if !errors.Is(err, errBudgetMoved) {
			return id, err
		}
	}
	// What was lost may be one budget of the two, so look at what holds now.
	account, err := s.Credits.Account(ctx, userID)
	if err != nil {
		return uuid.Nil, err
	}
	standing, err := s.standing(ctx, userID, access, account.Balance, now)
	if err != nil {
		return uuid.Nil, err
	}
	if refusal := standing.Decide(now, s.settings.Budget).Refusal; refusal != nil {
		return uuid.Nil, refusal
	}
	return uuid.Nil, errs.Unavailable(domain.CodeBusy, "EzCV AI is busy; please try again")
}

func (s *Service) tryHold(ctx context.Context, userID uuid.UUID, feature domain.Feature, access domain.Access, now time.Time) (uuid.UUID, error) {
	id, month := uuid.New(), domain.MonthOf(now)
	var usedUp bool
	err := s.UoW.WithinTransaction(ctx, func(txCtx context.Context) error {
		var account domain.CreditAccount
		if !access.Unlimited {
			var err error
			if account, err = s.Credits.LockAccount(txCtx, userID); err != nil {
				return err
			}
		}
		standing, err := s.standing(txCtx, userID, access, account.Balance, now)
		if err != nil {
			return err
		}
		decision := standing.Decide(now, s.settings.Budget)
		if decision.Refusal != nil {
			return decision.Refusal
		}
		if err := s.Requests.Create(txCtx, domain.AIRequest{
			ID: id, UserID: &userID, Feature: feature, Kind: decision.Kind, State: domain.StateHeld,
			Month: month, Model: s.settings.Model, CreatedAt: now,
		}); err != nil {
			return err
		}
		if decision.Kind != domain.KindUnlimited {
			if err := s.Credits.AddEntry(txCtx, domain.Entry{
				UserID: userID, Kind: decision.Kind, Delta: -1, Reason: domain.ReasonHold, RequestID: &id, At: now,
			}); err != nil {
				return err
			}
		}
		// Last, since everybody's requests wait for this row.
		used, reserved, err := s.Budget.Reserve(txCtx, month, decision.Kind.Cost(domain.ReserveMicros), s.settings.Budget)
		if err != nil {
			return err
		}
		if !reserved {
			return errBudgetMoved
		}
		usedUp = used.BudgetStep(s.settings.Budget) == 100
		return nil
	})
	if err != nil {
		return uuid.Nil, err
	}
	if usedUp {
		// The mail about it waits for the maintenance job.
		slog.ErrorContext(ctx, "the monthly budget of EzCV AI is used up: requests and sales pause until next month")
	}
	return id, nil
}

// standing adds what the decision needs beyond the balance.
func (s *Service) standing(ctx context.Context, userID uuid.UUID, access domain.Access, balance domain.Balance, now time.Time) (domain.Standing, error) {
	returnedOrHeld, err := s.Requests.CountReturnedOrHeld(ctx, userID, domain.StartOfDay(now))
	if err != nil {
		return domain.Standing{}, err
	}
	month, err := s.Budget.Month(ctx, domain.MonthOf(now))
	if err != nil {
		return domain.Standing{}, err
	}
	return domain.Standing{Access: access, Balance: balance, ReturnedOrHeld: returnedOrHeld, Month: month}, nil
}

// Settle ends a request: the credit is spent when something usable was
// delivered and returned otherwise, and the month keeps usage.CostMicros
// instead of the reservation, zero included. Settling again changes nothing.
// It also works when ctx is cancelled already: people close the tab.
func (s *Service) Settle(ctx context.Context, requestID uuid.UUID, delivered bool, usage domain.Usage) error {
	state := domain.StateReturned
	if delivered {
		state = domain.StateSpent
	}
	if usage.CostMicros < 0 {
		// It would make the budget larger. Nobody knows the real cost, so the
		// whole reservation stays counted.
		slog.ErrorContext(ctx, "negative AI cost; keeping the reservation", "requestId", requestID, "costMicros", usage.CostMicros)
		usage.CostMicros = domain.ReserveMicros
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), settleTimeout)
	defer cancel()
	_, err := s.finish(ctx, requestID, state, usage, s.now())
	return err
}

// finish reports whether it was the one that ended the request.
func (s *Service) finish(ctx context.Context, requestID uuid.UUID, state domain.RequestState, usage domain.Usage, now time.Time) (bool, error) {
	var finished bool
	err := s.UoW.WithinTransaction(ctx, func(txCtx context.Context) error {
		request, err := s.Requests.Get(txCtx, requestID)
		if err != nil || request.State != domain.StateHeld {
			return err
		}
		// Without an account there is nowhere to return a credit to: it was
		// deleted meanwhile, or the request took none.
		hasAccount := request.UserID != nil && request.Kind != domain.KindUnlimited
		if hasAccount {
			_, err := s.Credits.LockAccount(txCtx, *request.UserID)
			if errs.IsKind(err, errs.KindNotFound) {
				hasAccount = false
			} else if err != nil {
				return err
			}
		}
		locked, err := s.Requests.Lock(txCtx, requestID)
		if err != nil || locked.State != domain.StateHeld {
			return err
		}
		if err := s.Requests.Finish(txCtx, requestID, state, usage, now); err != nil {
			return err
		}
		if state == domain.StateReturned && hasAccount {
			if err := s.Credits.AddEntry(txCtx, domain.Entry{
				UserID: *request.UserID, Kind: request.Kind, Delta: 1, Reason: domain.ReasonReturn, RequestID: &requestID, At: now,
			}); err != nil {
				return err
			}
		}
		finished = true
		if usage.CostMicros == domain.ReserveMicros {
			return nil
		}
		return s.Budget.Adjust(txCtx, request.Month, request.Kind.Cost(usage.CostMicros-domain.ReserveMicros))
	})
	return finished && err == nil, err
}

// ReleaseStale returns the credits of requests nobody settled, because the
// server died midway, and says how many. The maintenance job runs it.
func (s *Service) ReleaseStale(ctx context.Context, now time.Time) (int64, error) {
	return s.releaseStale(ctx, nil, now)
}

func (s *Service) releaseStale(ctx context.Context, userID *uuid.UUID, now time.Time) (int64, error) {
	ids, err := s.Requests.Stale(ctx, userID, now.Add(-domain.StaleAfter), staleBatch)
	if err != nil {
		return 0, err
	}
	var released int64
	var failures []error
	for _, id := range ids {
		// Nobody knows what it cost, so the whole reservation stays counted.
		ok, err := s.finish(ctx, id, domain.StateReturned, domain.Usage{CostMicros: domain.ReserveMicros}, now)
		if err != nil {
			failures = append(failures, err)
		} else if ok {
			released++
		}
	}
	return released, errors.Join(failures...)
}
