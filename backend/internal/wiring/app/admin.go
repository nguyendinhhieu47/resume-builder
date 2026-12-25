package app

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	billingapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/app"
	billinginfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/infra"
	iddomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	idinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/infra"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// NewBillingAdmin assembles the owner's commands for prepaid AI credits. They
// need a database and no other setting.
func NewBillingAdmin(pool *pgxpool.Pool) *billingapp.Admin {
	accounts := billingAccountsAdapter{users: idinfra.NewPostgresUserRepo(pool)}
	return billingapp.NewAdmin(billingapp.AdminDeps{
		UoW:      postgres.NewTxManager(pool),
		Accounts: accounts,
		Finder:   accounts,
		Credits:  billinginfra.NewPostgresCreditRepo(pool),
		Orders:   billinginfra.NewPostgresOrderRepo(pool),
		Books:    billinginfra.NewPostgresAdminRepo(pool),
	})
}

// ByEmail finds a registered account; guests have no address of their own.
func (a billingAccountsAdapter) ByEmail(ctx context.Context, email string) (uuid.UUID, bool, error) {
	clean, err := iddomain.NormalizeEmail(email)
	if err != nil {
		return uuid.Nil, false, nil
	}
	user, err := a.users.GetByEmail(ctx, clean)
	if errs.IsKind(err, errs.KindNotFound) {
		return uuid.Nil, false, nil
	}
	if err != nil {
		return uuid.Nil, false, err
	}
	return user.ID, !user.IsAnonymous, nil
}
