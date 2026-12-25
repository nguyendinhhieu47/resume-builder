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

// Related must run in a transaction: its lock on transfers ends with that.
func (r *PostgresTransactionRepo) Related(ctx context.Context, t domain.Transfer, orderID *uuid.UUID) ([]domain.StoredTransfer, error) {
	failed := func(err error) error {
		return errs.Internal("DB_LIST_TRANSFERS", "Failed to read the transfers", err)
	}
	q := r.queries(ctx)
	if err := q.LockTransfers(ctx); err != nil {
		return nil, failed(err)
	}
	rows, err := q.ListRelatedTransactions(ctx, sqlcgen.ListRelatedTransactionsParams{
		Provider: t.Provider, Source: string(t.Source), TxID: t.ID, Reference: t.Reference, OrderID: orderID,
	})
	if err != nil {
		return nil, failed(err)
	}
	list := make([]domain.StoredTransfer, len(rows))
	for i, row := range rows {
		list[i] = domain.StoredTransfer{RowID: row.ID, OrderID: row.OrderID, Transfer: domain.Transfer{
			Provider: t.Provider, ID: row.ProviderTxID, Source: domain.TransferSource(row.Source), Account: row.Account,
			Incoming: true, AmountVND: row.AmountVnd, Reference: row.Reference, OccurredAt: row.OccurredAt,
		}}
		if row.OtherTxID != nil {
			list[i].OtherID, list[i].OtherReference = *row.OtherTxID, row.OtherReference
		}
		if row.Unreadable {
			list[i].Unreadable = "a stored field"
		}
	}
	return list, nil
}

func (r *PostgresTransactionRepo) SetCounterpart(ctx context.Context, id uuid.UUID, other domain.Transfer) error {
	if err := r.queries(ctx).SetTransactionCounterpart(ctx, sqlcgen.SetTransactionCounterpartParams{ID: id, OtherTxID: other.ID, OtherReference: other.Reference}); err != nil {
		return errs.Internal("DB_CHANGE_TRANSFER", "Failed to change the transfer", err)
	}
	return nil
}

func (r *PostgresTransactionRepo) Add(ctx context.Context, t domain.BankTransaction) error {
	err := r.queries(ctx).AddBankTransaction(ctx, sqlcgen.AddBankTransactionParams{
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
		return errs.Internal("DB_ADD_TRANSFER", "Failed to store the transfer", err)
	}
	return nil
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
