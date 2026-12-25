package infra

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/infra/sqlcgen"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type PostgresCreditRepo struct {
	pool *pgxpool.Pool
}

var _ domain.CreditRepository = (*PostgresCreditRepo)(nil)

func NewPostgresCreditRepo(pool *pgxpool.Pool) *PostgresCreditRepo {
	return &PostgresCreditRepo{pool: pool}
}

func (r *PostgresCreditRepo) queries(ctx context.Context) *sqlcgen.Queries {
	return sqlcgen.New(postgres.Executor(ctx, r.pool))
}

func toDomainAccount(row sqlcgen.CreditAccount) domain.CreditAccount {
	return domain.CreditAccount{
		UserID:         row.UserID,
		Balance:        domain.Balance{Free: int(row.FreeBalance), Paid: int(row.PaidBalance)},
		TrialDecidedAt: row.TrialDecidedAt,
	}
}

func accountNotFound() error {
	return errs.NotFound("ACCOUNT_NOT_FOUND", "This account no longer exists")
}

func (r *PostgresCreditRepo) Account(ctx context.Context, userID uuid.UUID) (domain.CreditAccount, error) {
	row, err := r.queries(ctx).GetCreditAccount(ctx, userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.CreditAccount{UserID: userID}, nil
	}
	if err != nil {
		return domain.CreditAccount{}, errs.Internal("DB_GET_CREDITS", "Failed to read the credits", err)
	}
	return toDomainAccount(row), nil
}

func (r *PostgresCreditRepo) LockAccount(ctx context.Context, userID uuid.UUID) (domain.CreditAccount, error) {
	q := r.queries(ctx)
	if err := q.CreateCreditAccount(ctx, userID); err != nil {
		return domain.CreditAccount{}, errs.Internal("DB_LOCK_CREDITS", "Failed to read the credits", err)
	}
	row, err := q.GetCreditAccountForUpdate(ctx, userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.CreditAccount{}, accountNotFound()
	}
	if err != nil {
		return domain.CreditAccount{}, errs.Internal("DB_LOCK_CREDITS", "Failed to read the credits", err)
	}
	return toDomainAccount(row), nil
}

func (r *PostgresCreditRepo) AddEntry(ctx context.Context, e domain.Entry) error {
	n, err := r.queries(ctx).AddCreditEntry(ctx, sqlcgen.AddCreditEntryParams{
		UserID:        e.UserID,
		Kind:          string(e.Kind),
		Delta:         toInt32(e.Delta),
		Reason:        string(e.Reason),
		OrderID:       e.OrderID,
		RequestID:     e.RequestID,
		TransactionID: e.TransactionID,
		Note:          e.Note,
		CreatedAt:     e.At,
	})
	if err != nil {
		return errs.Internal("DB_CHANGE_CREDITS", "Failed to change the credits", err)
	}
	if n != 1 {
		return errs.Internal("DB_CHANGE_CREDITS", "Failed to change the credits", errors.New("no credit account"))
	}
	return nil
}

func (r *PostgresCreditRepo) DecideTrial(ctx context.Context, userID uuid.UUID, at time.Time) error {
	if err := r.queries(ctx).DecideTrial(ctx, sqlcgen.DecideTrialParams{UserID: userID, At: at}); err != nil {
		return errs.Internal("DB_DECIDE_TRIAL", "Failed to change the credits", err)
	}
	return nil
}

func (r *PostgresCreditRepo) HadTrial(ctx context.Context, userID uuid.UUID) (bool, error) {
	had, err := r.queries(ctx).HadTrial(ctx, userID)
	if err != nil {
		return false, errs.Internal("DB_GET_CREDITS", "Failed to read the credits", err)
	}
	return had, nil
}

func (r *PostgresCreditRepo) ClaimTrialAddress(ctx context.Context, addressHash string, at time.Time) (bool, error) {
	n, err := r.queries(ctx).ClaimTrialAddress(ctx, sqlcgen.ClaimTrialAddressParams{AddressHash: addressHash, GrantedAt: at})
	if err != nil {
		return false, errs.Internal("DB_CLAIM_TRIAL", "Failed to change the credits", err)
	}
	return n == 1, nil
}

func (r *PostgresCreditRepo) History(ctx context.Context, userID uuid.UUID, before int64, limit int) ([]domain.HistoryItem, error) {
	rows, err := r.queries(ctx).ListCreditHistory(ctx, sqlcgen.ListCreditHistoryParams{
		UserID:  userID,
		Before:  before,
		MaxRows: toInt32(limit),
	})
	if err != nil {
		return nil, errs.Internal("DB_LIST_CREDITS", "Failed to read the credit history", err)
	}
	items := make([]domain.HistoryItem, len(rows))
	for i, row := range rows {
		items[i] = domain.HistoryItem{
			ID:        row.ID,
			Reason:    domain.EntryReason(row.Reason),
			Kind:      domain.Kind(row.Kind),
			Delta:     int(row.Delta),
			At:        row.CreatedAt,
			OrderCode: row.OrderCode,
			Returned:  row.Returned,
		}
		if row.Pack != nil {
			items[i].Pack = domain.PackID(*row.Pack)
		}
		if row.Feature != nil {
			items[i].Feature = domain.Feature(*row.Feature)
		}
	}
	return items, nil
}
