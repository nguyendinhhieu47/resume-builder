// Package app holds the use cases of prepaid AI credits.
package app

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

// Deps are the ports the service works through; all but TransferList are required.
type Deps struct {
	UoW       uow.UnitOfWork
	Accounts  domain.Accounts
	Credits   domain.CreditRepository
	Requests  domain.RequestRepository
	Budget    domain.BudgetRepository
	Addresses domain.AddressHasher
	Grants    domain.GrantCounter

	Orders       domain.OrderRepository
	Transactions domain.TransactionRepository
	// TransferList is nil without an API token: then nothing is reconciled.
	TransferList domain.TransferList
	Owner        domain.OwnerNotifier
}

type Settings struct {
	// Configured is whether the owner has set an AI key.
	Configured bool
	// Unlimited opens EzCV AI to every session, without credits or a confirmed
	// address. The total budget still holds.
	Unlimited bool
	// Model is written down with each request.
	Model string
	// Budget is the most EzCV AI may cost in a month.
	Budget domain.Spend
	// Payment is the account that buyers send money to; empty when selling is
	// not set up.
	Payment domain.BankAccount
	// SalesPaused stops new orders. Orders already made, and money that comes
	// for them, go on as before.
	SalesPaused bool
	// SupportEmail is shown to buyers; without one nothing is sold.
	SupportEmail string
	// Donation is an account for people who want to support the site; empty for
	// none. Selling does not depend on it.
	Donation domain.BankAccount
}

// Service runs on tables the user scope has no access to, so its transactions
// are unscoped. Their lock order is in domain/ports.go.
type Service struct {
	Deps
	settings Settings
	now      func() time.Time
}

func NewService(deps Deps, settings Settings) *Service {
	return &Service{Deps: deps, settings: settings, now: time.Now}
}

// access says who the caller is, before any balance is read.
func (s *Service) access(ctx context.Context, userID uuid.UUID) (domain.Access, error) {
	account, err := s.Accounts.Status(ctx, userID)
	if err != nil {
		return domain.Access{}, err
	}
	return domain.Access{Account: account, Configured: s.settings.Configured, Unlimited: s.settings.Unlimited}, nil
}
