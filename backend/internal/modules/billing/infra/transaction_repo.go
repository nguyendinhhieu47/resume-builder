package infra

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/infra/sqlcgen"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// PostgresTransactionRepo keeps the received bank transfers.
type PostgresTransactionRepo struct {
	pool *pgxpool.Pool
}

var _ domain.TransactionRepository = (*PostgresTransactionRepo)(nil)

func NewPostgresTransactionRepo(pool *pgxpool.Pool) *PostgresTransactionRepo {
	return &PostgresTransactionRepo{pool: pool}
}

func (r *PostgresTransactionRepo) queries(ctx context.Context) *sqlcgen.Queries {
	return sqlcgen.New(postgres.Executor(ctx, r.pool))
}

// Add must run in a transaction: its lock on the transfer ends with that.
func (r *PostgresTransactionRepo) Add(ctx context.Context, t domain.BankTransaction) (bool, error) {
	failed := func(err error) error {
		return errs.Internal("DB_ADD_TRANSFER", "Failed to store the transfer", err)
	}
	q := r.queries(ctx)
	if t.Reference != "" {
		if err := q.LockTransfer(ctx, sqlcgen.LockTransferParams{Account: t.Account, AmountVnd: t.AmountVND, Reference: t.Reference}); err != nil {
			return false, failed(err)
		}
		known, err := q.IsTransferKnownElsewhere(ctx, sqlcgen.IsTransferKnownElsewhereParams{
			Provider: t.Provider, Source: string(t.Source), Reference: t.Reference, AmountVnd: t.AmountVND, Account: t.Account, OrderID: t.OrderID,
		})
		if err != nil {
			return false, failed(err)
		}
		if known {
			return false, nil
		}
	}
	n, err := q.AddBankTransaction(ctx, sqlcgen.AddBankTransactionParams{
		ID:           t.ID,
		Provider:     t.Provider,
		ProviderTxID: t.Transfer.ID,
		Source:       string(t.Source),
		Account:      t.Account,
		AmountVnd:    t.AmountVND,
		Content:      t.Content,
		Reference:    t.Reference,
		OrderID:      t.OrderID,
		OccurredAt:   t.OccurredAt,
		CreatedAt:    t.CreatedAt,
	})
	if err != nil {
		return false, failed(err)
	}
	return n == 1, nil
}

func (r *PostgresTransactionRepo) Decide(ctx context.Context, id uuid.UUID, v domain.Verdict) error {
	var reason *string
	if v.Reason != "" {
		text := string(v.Reason)
		reason = &text
	}
	err := r.queries(ctx).DecideBankTransaction(ctx, sqlcgen.DecideBankTransactionParams{
		ID: id, State: string(v.State()), Reason: reason, Credits: toInt32(v.Credits),
	})
	if err != nil {
		return errs.Internal("DB_DECIDE_TRANSFER", "Failed to store the transfer", err)
	}
	return nil
}

func (r *PostgresTransactionRepo) Unnotified(ctx context.Context, limit int) ([]domain.Attention, error) {
	rows, err := r.queries(ctx).ListUnnotifiedTransactions(ctx, toInt32(limit))
	if err != nil {
		return nil, errs.Internal("DB_LIST_TRANSFERS", "Failed to read the transfers", err)
	}
	list := make([]domain.Attention, len(rows))
	for i, row := range rows {
		list[i] = domain.Attention{
			TransactionID: row.ID, ProviderID: row.ProviderTxID, AmountVND: row.AmountVnd, OccurredAt: row.OccurredAt,
		}
		if row.AttentionReason != nil {
			list[i].Reason = domain.AttentionReason(*row.AttentionReason)
		}
		if row.Code != nil {
			list[i].OrderCode = *row.Code
		}
	}
	return list, nil
}

func (r *PostgresTransactionRepo) MarkNotified(ctx context.Context, id uuid.UUID, at time.Time) error {
	if err := r.queries(ctx).MarkTransactionNotified(ctx, sqlcgen.MarkTransactionNotifiedParams{ID: id, At: at}); err != nil {
		return errs.Internal("DB_NOTIFY_TRANSFER", "Failed to change the transfer", err)
	}
	return nil
}
