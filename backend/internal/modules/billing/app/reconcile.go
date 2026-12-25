package app

import (
	"context"
	"errors"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
)

// reconcileDays is how far back Reconcile looks for missed transfers.
const reconcileDays = 3

// Reconcile asks the payment service for the transfers of the last three days
// and takes in those no report came for, by the same rules. It says how many;
// NotifyAttention sends the mails about them.
func (s *Service) Reconcile(ctx context.Context, now time.Time) (int, error) {
	if s.TransferList == nil || s.settings.Payment.Number == "" {
		return 0, nil
	}
	transfers, err := s.TransferList.Since(ctx, s.settings.Payment.Number, now.AddDate(0, 0, -reconcileDays))
	if err != nil {
		return 0, err
	}
	recovered := 0
	var failures []error
	for _, t := range transfers {
		_, isNew, err := s.receive(ctx, t)
		if err != nil {
			failures = append(failures, err)
		} else if isNew {
			recovered++
		}
	}
	return recovered, errors.Join(failures...)
}

// AlertBudget mails the owner when this month's AI cost has reached 50, 80 or
// 100 percent of the budget, once per step. Steps passed together are one mail.
func (s *Service) AlertBudget(ctx context.Context, now time.Time) error {
	if !s.Owner.Enabled() {
		return nil
	}
	month := domain.MonthOf(now)
	used, err := s.Budget.Month(ctx, month)
	if err != nil {
		return err
	}
	step := used.BudgetStep(s.settings.Budget)
	if step == 0 {
		return nil
	}
	alerted, err := s.Budget.AlertedStep(ctx, month)
	if err != nil || step <= alerted {
		return err
	}
	sendCtx, cancel := context.WithTimeout(ctx, mailTimeout)
	defer cancel()
	if err := s.Owner.SendBudgetAlert(sendCtx, domain.BudgetAlert{
		Step: step, Month: month, Used: used.Total, Limit: s.settings.Budget.Total, ResumesAt: domain.NextMonth(now),
	}); err != nil {
		return err
	}
	return s.Budget.SetAlertedStep(ctx, month, step)
}
