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

// PostgresAdminRepo is the owner's view of the books.
type PostgresAdminRepo struct {
	pool *pgxpool.Pool
}

var _ domain.AdminRepository = (*PostgresAdminRepo)(nil)

func NewPostgresAdminRepo(pool *pgxpool.Pool) *PostgresAdminRepo {
	return &PostgresAdminRepo{pool: pool}
}

func (r *PostgresAdminRepo) queries(ctx context.Context) *sqlcgen.Queries {
	return sqlcgen.New(postgres.Executor(ctx, r.pool))
}

func booksUnread(err error) error {
	return errs.Internal("DB_READ_BOOKS", "Failed to read the books", err)
}

func (r *PostgresAdminRepo) Unmatched(ctx context.Context) ([]domain.Unmatched, error) {
	rows, err := r.queries(ctx).ListAttentionTransactions(ctx)
	if err != nil {
		return nil, booksUnread(err)
	}
	list := make([]domain.Unmatched, len(rows))
	for i, row := range rows {
		list[i] = domain.Unmatched{
			ID: row.ID, OccurredAt: row.OccurredAt, AmountVND: row.AmountVnd, UserID: row.UserID,
			Credits: int(row.CreditsGranted), OtherCredits: int(row.OtherCredits), Content: row.Content,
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

func (r *PostgresAdminRepo) Hold(ctx context.Context, id uuid.UUID) (domain.HeldTransfer, error) {
	row, err := r.queries(ctx).GetBankTransactionForUpdate(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.HeldTransfer{}, errs.NotFound("TRANSFER_NOT_FOUND", "There is no transfer with this id")
	}
	if err != nil {
		return domain.HeldTransfer{}, booksUnread(err)
	}
	held := domain.HeldTransfer{
		State: domain.TransactionState(row.State), Note: row.OwnerNote, AmountVND: row.AmountVnd, Credits: int(row.CreditsGranted),
		OccurredAt: row.OccurredAt, OrderID: row.OrderID, BuyerID: row.UserID,
	}
	if row.AttentionReason != nil {
		held.Reason = domain.AttentionReason(*row.AttentionReason)
	}
	if row.Code != nil {
		held.OrderCode = *row.Code
	}
	return held, nil
}

func (r *PostgresAdminRepo) Find(ctx context.Context, codes []string, userID *uuid.UUID) ([]domain.FoundTransfer, error) {
	rows, err := r.queries(ctx).FindTransactions(ctx, sqlcgen.FindTransactionsParams{Codes: codes, UserID: userID})
	if err != nil {
		return nil, booksUnread(err)
	}
	list := make([]domain.FoundTransfer, len(rows))
	for i, row := range rows {
		list[i] = domain.FoundTransfer{
			ID: row.ID, OccurredAt: row.OccurredAt, AmountVND: row.AmountVnd,
			State: domain.TransactionState(row.State), Credits: int(row.CreditsGranted),
		}
		if row.Code != nil {
			list[i].OrderCode = *row.Code
		}
	}
	return list, nil
}

func (r *PostgresAdminRepo) Close(ctx context.Context, id uuid.UUID, state domain.TransactionState, addCredits int, note string) error {
	err := r.queries(ctx).CloseBankTransaction(ctx, sqlcgen.CloseBankTransactionParams{
		ID: id, State: string(state), AddCredits: toInt32(addCredits), Note: note,
	})
	if err != nil {
		return errs.Internal("DB_CHANGE_TRANSFER", "Failed to change the transfer", err)
	}
	return nil
}

func (r *PostgresAdminRepo) Recipients(ctx context.Context, transactionID uuid.UUID) ([]domain.Recipient, error) {
	rows, err := r.queries(ctx).ListTransactionRecipients(ctx, transactionID)
	if err != nil {
		return nil, booksUnread(err)
	}
	list := make([]domain.Recipient, len(rows))
	for i, row := range rows {
		list[i] = domain.Recipient{UserID: row.UserID, Credits: int(row.Credits)}
	}
	return list, nil
}

func (r *PostgresAdminRepo) Given(ctx context.Context, userID uuid.UUID, credits int, note string, since time.Time) (bool, error) {
	given, err := r.queries(ctx).FindGift(ctx, sqlcgen.FindGiftParams{
		UserID: userID, Credits: toInt32(credits), Note: note, Since: since,
	})
	if err != nil {
		return false, booksUnread(err)
	}
	return given, nil
}

func (r *PostgresAdminRepo) Report(ctx context.Context, month, from, to time.Time) (domain.MonthReport, error) {
	row, err := r.queries(ctx).GetMonthReport(ctx, sqlcgen.GetMonthReportParams{Month: toDate(month), Since: from, Until: to})
	if err != nil {
		return domain.MonthReport{}, booksUnread(err)
	}
	return domain.MonthReport{
		Month:    month,
		Received: int(row.Received), ReceivedVND: row.ReceivedVnd,
		Refunded: int(row.Refunded), RefundedVND: row.RefundedVnd,
		Doubtful: int(row.Doubtful), DoubtfulVND: row.DoubtfulVnd,
		Sold: int(row.Sold), Given: int(row.Given), UsedFree: int(row.UsedFree), UsedPaid: int(row.UsedPaid), Returned: int(row.Returned),
		CostMicros: row.CostMicros, CreditCostMicros: row.CreditCostMicros,
	}, nil
}
