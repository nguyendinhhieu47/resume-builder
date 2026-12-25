package app

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
)

const (
	// reconcileDays is how far back Reconcile looks for missed transfers.
	reconcileDays = 3
	// maxNamed is how many unreadable transfers an error names.
	maxNamed = 10
)

// Reconcile asks the payment service for the transfers of the last three days
// and takes in those no report came for, by the same rules. It says how many;
// NotifyAttention sends the mails about them. One that fails or cannot be read
// is part of the error and does not keep back the others.
func (s *Service) Reconcile(ctx context.Context, now time.Time) (int, error) {
	if s.TransferList == nil || s.settings.Payment.Number == "" {
		return 0, nil
	}
	// With an error there may still be a part of the list.
	transfers, err := s.TransferList.Since(ctx, now.AddDate(0, 0, -reconcileDays))
	failures := []error{err}
	// Oldest first: what another source reported takes its own report before a
	// later payment is compared with it.
	slices.SortStableFunc(transfers, byBankTime)
	recovered := 0
	var unreadable []string
	for _, t := range transfers {
		if t.Unreadable != "" {
			// Not stored: the list is read again by every run, and says so again.
			concerns, err := s.concernsUs(ctx, t)
			failures = append(failures, err)
			if concerns {
				unreadable = append(unreadable, t.Unreadable)
			}
			continue
		}
		_, isNew, err := s.receive(ctx, t)
		failures = append(failures, err)
		if err == nil && isNew {
			recovered++
		}
	}
	if n := len(unreadable); n > 0 {
		failures = append(failures, fmt.Errorf("%d listed transfers could not be read: %s", n, strings.Join(unreadable[:min(n, maxNamed)], "; ")))
	}
	return recovered, errors.Join(failures...)
}

// byBankTime puts a transfer without a time last: it is stored as of now.
func byBankTime(a, b domain.Transfer) int {
	if a.OccurredAt.IsZero() != b.OccurredAt.IsZero() {
		if a.OccurredAt.IsZero() {
			return 1
		}
		return -1
	}
	return a.OccurredAt.Compare(b.OccurredAt)
}

// concernsUs is false for what receive would ignore.
func (s *Service) concernsUs(ctx context.Context, t domain.Transfer) (bool, error) {
	if !bringsMoney(t) || s.isOurs(t) {
		return bringsMoney(t), nil
	}
	order, err := s.orderIn(ctx, cleanText(t.Content))
	return order != nil, err
}

// AlertBudget mails the owner when this month's AI cost has reached 50, 80 or
// 100 percent of the budget, once per step. Steps passed together are one mail.
// With another budget the steps start again.
func (s *Service) AlertBudget(ctx context.Context, now time.Time) error {
	if !s.Owner.Enabled() {
		return nil
	}
	month := domain.MonthOf(now)
	used, err := s.Budget.Month(ctx, month)
	if err != nil {
		return err
	}
	limit := s.settings.Budget.Total
	step := used.BudgetStep(s.settings.Budget)
	if step == 0 {
		return nil
	}
	alerted, err := s.Budget.AlertedStep(ctx, month, limit)
	if err != nil || step <= alerted {
		return err
	}
	sendCtx, cancel := context.WithTimeout(ctx, mailTimeout)
	defer cancel()
	if err := s.Owner.SendBudgetAlert(sendCtx, domain.BudgetAlert{
		Step: step, Month: month, Used: used.Total, Limit: limit, ResumesAt: domain.NextMonth(now),
	}); err != nil {
		return err
	}
	return s.Budget.SetAlertedStep(ctx, month, limit, step)
}
