package app

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
)

// historyPage is how many rows one page of the history has.
const historyPage = 30

// errGrantLimit undoes a grant beyond the daily limit of an IP address.
var errGrantLimit = errors.New("too many free credits from this address today")

// Overview is what a person sees about their credits.
type Overview struct {
	// Configured is whether this server has EzCV AI at all. Reason may name
	// something else first, such as a missing account.
	Configured bool
	// Available is whether a request could start now; Reason is the error code
	// Hold would give otherwise.
	Available  bool
	Reason     string
	Free, Paid int
	// Next is the kind of credit the next request takes; empty when there can
	// be none, or when it takes none.
	Next domain.Kind
	// TrialExhausted is true when free credits are left but stopped until next month.
	TrialExhausted bool
	// TrialPending is true when free credits are still to come: too many people
	// on this network got theirs today, and a visit on another day decides.
	TrialPending bool
	// TrialUsedBefore is true when none will come: the mailbox had them with
	// another account.
	TrialUsedBefore bool
	// ResumesAt is when Reason ends by itself; nil when it does not.
	ResumesAt *time.Time
	Unlimited bool
}

// Overview first returns the person's lost credits, then decides about the free
// ones when that has not happened yet. clientIP limits how many are given.
func (s *Service) Overview(ctx context.Context, userID uuid.UUID, clientIP string) (Overview, error) {
	now := s.now()
	access, err := s.access(ctx, userID)
	if err != nil {
		return Overview{}, err
	}
	if _, err := s.releaseStale(ctx, &userID, now); err != nil {
		return Overview{}, err
	}
	account, err := s.Credits.Account(ctx, userID)
	if err != nil {
		return Overview{}, err
	}
	if account.TrialDecidedAt == nil && access.Account.Registered && access.Account.EmailConfirmed && !access.Unlimited {
		if err := s.decideTrial(ctx, userID, access.Account.Email, clientIP, now); err != nil {
			return Overview{}, err
		}
		if account, err = s.Credits.Account(ctx, userID); err != nil {
			return Overview{}, err
		}
	}
	// Only a confirmed account can expect free credits.
	expectsTrial := access.Account.Refusal() == nil && !access.Unlimited
	var usedBefore bool
	if expectsTrial && account.TrialDecidedAt != nil && account.Balance.Free == 0 {
		had, err := s.Credits.HadTrial(ctx, userID)
		if err != nil {
			return Overview{}, err
		}
		usedBefore = !had
	}
	standing, err := s.standing(ctx, userID, access, account.Balance, now)
	if err != nil {
		return Overview{}, err
	}
	decision := standing.Decide(now, s.settings.Budget)
	overview := Overview{
		Configured:      access.Configured,
		Available:       decision.Refusal == nil,
		Free:            account.Balance.Free,
		Paid:            account.Balance.Paid,
		TrialExhausted:  decision.TrialExhausted,
		TrialPending:    expectsTrial && account.TrialDecidedAt == nil,
		TrialUsedBefore: usedBefore,
		ResumesAt:       decision.ResumesAt,
		Unlimited:       access.Unlimited,
	}
	if decision.Refusal != nil {
		overview.Reason = decision.Refusal.Code
	}
	if decision.Kind != domain.KindUnlimited {
		overview.Next = decision.Kind
	}
	return overview, nil
}

// decideTrial gives the free credits of a confirmed account, or records that
// its mailbox had them before. Beyond the daily limit of the IP address nothing
// is given and nothing decided, so that a later visit can succeed.
func (s *Service) decideTrial(ctx context.Context, userID uuid.UUID, email, clientIP string, now time.Time) error {
	err := s.UoW.WithinTransaction(ctx, func(txCtx context.Context) error {
		account, err := s.Credits.LockAccount(txCtx, userID)
		if err != nil || account.TrialDecidedAt != nil {
			return err
		}
		if err := s.Credits.DecideTrial(txCtx, userID, now); err != nil {
			return err
		}
		fresh, err := s.Credits.ClaimTrialAddress(txCtx, s.Addresses.Hash(domain.TrialAddress(email)), now)
		if err != nil || !fresh {
			return err
		}
		granted, err := s.Grants.Add(txCtx, clientIP, now)
		if err != nil {
			return err
		}
		if granted > domain.MaxGrantsPerIP {
			return errGrantLimit
		}
		return s.Credits.AddEntry(txCtx, domain.Entry{
			UserID: userID, Kind: domain.KindFree, Delta: domain.FreeCredits, Reason: domain.ReasonTrial, At: now,
		})
	})
	if errors.Is(err, errGrantLimit) {
		return nil
	}
	return err
}

// HistoryPage is one page of the history, newest first. Next is where the
// following page starts, 0 on the last one.
type HistoryPage struct {
	Items []domain.HistoryItem
	Next  int64
}

func (s *Service) History(ctx context.Context, userID uuid.UUID, before int64) (HistoryPage, error) {
	items, err := s.Credits.History(ctx, userID, before, historyPage+1)
	if err != nil {
		return HistoryPage{}, err
	}
	var page HistoryPage
	if len(items) > historyPage {
		items = items[:historyPage]
		page.Next = items[historyPage-1].ID
	}
	for i := range items {
		// The credit came back, so the row is no loss. The sum of all rows
		// stays the balance.
		if items[i].Returned {
			items[i].Reason, items[i].Delta = domain.ReasonReturn, 0
		}
	}
	page.Items = items
	return page, nil
}
