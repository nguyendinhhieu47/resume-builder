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

type PostgresOrderRepo struct {
	pool *pgxpool.Pool
}

var _ domain.OrderRepository = (*PostgresOrderRepo)(nil)

func NewPostgresOrderRepo(pool *pgxpool.Pool) *PostgresOrderRepo {
	return &PostgresOrderRepo{pool: pool}
}

func (r *PostgresOrderRepo) queries(ctx context.Context) *sqlcgen.Queries {
	return sqlcgen.New(postgres.Executor(ctx, r.pool))
}

func toDomainOrder(row sqlcgen.CreditOrder) domain.Order {
	return domain.Order{
		ID:        row.ID,
		UserID:    row.UserID,
		Code:      row.Code,
		Pack:      domain.PackID(row.Pack),
		PriceVND:  row.PriceVnd,
		Credits:   int(row.Credits),
		CreatedAt: row.CreatedAt,
		PaidAt:    row.PaidAt,
	}
}

func readOrderFailed(err error) error {
	return errs.Internal("DB_GET_ORDER", "Failed to read the order", err)
}

func (r *PostgresOrderRepo) Create(ctx context.Context, o domain.Order) error {
	err := r.queries(ctx).CreateCreditOrder(ctx, sqlcgen.CreateCreditOrderParams{
		ID:        o.ID,
		UserID:    o.UserID,
		Code:      o.Code,
		Pack:      string(o.Pack),
		PriceVnd:  o.PriceVND,
		Credits:   toInt32(o.Credits),
		CreatedAt: o.CreatedAt,
	})
	if err != nil {
		return errs.Internal("DB_CREATE_ORDER", "Failed to create the order", err)
	}
	return nil
}

func (r *PostgresOrderRepo) Reusable(ctx context.Context, userID uuid.UUID, pack domain.PackID, after time.Time) (domain.Order, bool, error) {
	row, err := r.queries(ctx).FindReusableOrder(ctx, sqlcgen.FindReusableOrderParams{UserID: userID, Pack: string(pack), After: after})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Order{}, false, nil
	}
	if err != nil {
		return domain.Order{}, false, readOrderFailed(err)
	}
	return toDomainOrder(row), true, nil
}

func (r *PostgresOrderRepo) CountSince(ctx context.Context, userID uuid.UUID, since time.Time) (int, error) {
	n, err := r.queries(ctx).CountCreditOrders(ctx, sqlcgen.CountCreditOrdersParams{UserID: userID, Since: since})
	if err != nil {
		return 0, readOrderFailed(err)
	}
	return int(n), nil
}

func (r *PostgresOrderRepo) Get(ctx context.Context, userID, id uuid.UUID) (domain.Order, domain.Received, error) {
	row, err := r.queries(ctx).GetCreditOrder(ctx, sqlcgen.GetCreditOrderParams{ID: id, UserID: userID})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Order{}, domain.Received{}, errs.NotFound(domain.CodeOrderNotFound, "There is no such order")
	}
	if err != nil {
		return domain.Order{}, domain.Received{}, readOrderFailed(err)
	}
	return toDomainOrder(row.CreditOrder), domain.Received{
		VND: row.ReceivedVnd, RefundedVND: row.RefundedVnd,
		Credits: int(row.ReceivedCredits), RefundedCredits: int(row.RefundedCredits),
	}, nil
}

func (r *PostgresOrderRepo) ByCodes(ctx context.Context, codes []string) ([]domain.Order, error) {
	rows, err := r.queries(ctx).ListCreditOrdersByCode(ctx, codes)
	if err != nil {
		return nil, readOrderFailed(err)
	}
	orders := make([]domain.Order, len(rows))
	for i, row := range rows {
		orders[i] = toDomainOrder(row)
	}
	return orders, nil
}

func (r *PostgresOrderRepo) MarkPaid(ctx context.Context, id uuid.UUID, at time.Time) error {
	if err := r.queries(ctx).MarkCreditOrderPaid(ctx, sqlcgen.MarkCreditOrderPaidParams{ID: id, At: at}); err != nil {
		return errs.Internal("DB_PAY_ORDER", "Failed to change the order", err)
	}
	return nil
}
