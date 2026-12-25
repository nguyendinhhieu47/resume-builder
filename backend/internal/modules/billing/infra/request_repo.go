package infra

import (
	"context"
	"errors"
	"math"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/infra/sqlcgen"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// PostgresRequestRepo keeps the requests to EzCV AI and what they cost per month.
type PostgresRequestRepo struct {
	pool *pgxpool.Pool
}

var (
	_ domain.RequestRepository = (*PostgresRequestRepo)(nil)
	_ domain.BudgetRepository  = (*PostgresRequestRepo)(nil)
)

func NewPostgresRequestRepo(pool *pgxpool.Pool) *PostgresRequestRepo {
	return &PostgresRequestRepo{pool: pool}
}

func (r *PostgresRequestRepo) queries(ctx context.Context) *sqlcgen.Queries {
	return sqlcgen.New(postgres.Executor(ctx, r.pool))
}

func toDate(t time.Time) pgtype.Date { return pgtype.Date{Time: t, Valid: true} }

func toInt32(n int) int32 {
	return int32(max(math.MinInt32, min(math.MaxInt32, n))) //nolint:gosec // held within the range
}

func toDomainRequest(row sqlcgen.AiRequest) domain.AIRequest {
	return domain.AIRequest{
		ID:      row.ID,
		UserID:  row.UserID,
		Feature: domain.Feature(row.Feature),
		Kind:    domain.Kind(row.Kind),
		State:   domain.RequestState(row.State),
		Month:   row.Month.Time,
		Model:   row.Model,
		Usage: domain.Usage{
			InputTokens:  int(row.InputTokens),
			OutputTokens: int(row.OutputTokens),
			CostMicros:   row.CostMicros,
		},
		CreatedAt: row.CreatedAt,
		SettledAt: row.SettledAt,
	}
}

func (r *PostgresRequestRepo) Create(ctx context.Context, a domain.AIRequest) error {
	err := r.queries(ctx).CreateAIRequest(ctx, sqlcgen.CreateAIRequestParams{
		ID:        a.ID,
		UserID:    a.UserID,
		Feature:   string(a.Feature),
		Kind:      string(a.Kind),
		State:     string(a.State),
		Month:     toDate(a.Month),
		Model:     a.Model,
		CreatedAt: a.CreatedAt,
	})
	if postgres.IsForeignKeyViolation(err, "") {
		return accountNotFound()
	}
	if err != nil {
		return errs.Internal("DB_CREATE_AI_REQUEST", "Failed to start the request", err)
	}
	return nil
}

func (r *PostgresRequestRepo) Get(ctx context.Context, id uuid.UUID) (domain.AIRequest, error) {
	return foundRequest(r.queries(ctx).GetAIRequest(ctx, id))
}

func (r *PostgresRequestRepo) Lock(ctx context.Context, id uuid.UUID) (domain.AIRequest, error) {
	return foundRequest(r.queries(ctx).GetAIRequestForUpdate(ctx, id))
}

func foundRequest(row sqlcgen.AiRequest, err error) (domain.AIRequest, error) {
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.AIRequest{}, errs.NotFound("AI_REQUEST_NOT_FOUND", "No such request")
	}
	if err != nil {
		return domain.AIRequest{}, errs.Internal("DB_GET_AI_REQUEST", "Failed to read the request", err)
	}
	return toDomainRequest(row), nil
}

func (r *PostgresRequestRepo) Finish(ctx context.Context, id uuid.UUID, state domain.RequestState, usage domain.Usage, at time.Time) error {
	err := r.queries(ctx).FinishAIRequest(ctx, sqlcgen.FinishAIRequestParams{
		ID:           id,
		State:        string(state),
		InputTokens:  toInt32(usage.InputTokens),
		OutputTokens: toInt32(usage.OutputTokens),
		CostMicros:   usage.CostMicros,
		SettledAt:    at,
	})
	if err != nil {
		return errs.Internal("DB_FINISH_AI_REQUEST", "Failed to settle the request", err)
	}
	return nil
}

func (r *PostgresRequestRepo) CountReturnedOrHeld(ctx context.Context, userID uuid.UUID, since time.Time) (int, error) {
	n, err := r.queries(ctx).CountReturnedOrHeldAIRequests(ctx, sqlcgen.CountReturnedOrHeldAIRequestsParams{UserID: userID, Since: since})
	if err != nil {
		return 0, errs.Internal("DB_COUNT_AI_REQUESTS", "Failed to read the credits", err)
	}
	return int(n), nil
}

func (r *PostgresRequestRepo) Stale(ctx context.Context, userID *uuid.UUID, before time.Time, limit int) ([]uuid.UUID, error) {
	ids, err := r.queries(ctx).ListStaleAIRequests(ctx, sqlcgen.ListStaleAIRequestsParams{
		Before:  before,
		UserID:  userID,
		MaxRows: toInt32(limit),
	})
	if err != nil {
		return nil, errs.Internal("DB_LIST_AI_REQUESTS", "Failed to read the credits", err)
	}
	return ids, nil
}

func (r *PostgresRequestRepo) Month(ctx context.Context, month time.Time) (domain.Spend, error) {
	row, err := r.queries(ctx).GetBudgetMonth(ctx, toDate(month))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Spend{}, nil
	}
	if err != nil {
		return domain.Spend{}, errs.Internal("DB_GET_BUDGET", "Failed to read the credits", err)
	}
	return domain.Spend{Trial: row.TrialMicros, Total: row.TotalMicros}, nil
}

func (r *PostgresRequestRepo) Reserve(ctx context.Context, month time.Time, add, limit domain.Spend) (domain.Spend, bool, error) {
	row, err := r.queries(ctx).ReserveBudget(ctx, sqlcgen.ReserveBudgetParams{
		Month:      toDate(month),
		AddTrial:   add.Trial,
		AddTotal:   add.Total,
		LimitTrial: limit.Trial,
		LimitTotal: limit.Total,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Spend{}, false, nil
	}
	if err != nil {
		return domain.Spend{}, false, errs.Internal("DB_RESERVE_BUDGET", "Failed to start the request", err)
	}
	return domain.Spend{Trial: row.TrialMicros, Total: row.TotalMicros}, true, nil
}

func (r *PostgresRequestRepo) Adjust(ctx context.Context, month time.Time, by domain.Spend) error {
	err := r.queries(ctx).AdjustBudgetMonth(ctx, sqlcgen.AdjustBudgetMonthParams{
		Month:   toDate(month),
		ByTrial: by.Trial,
		ByTotal: by.Total,
	})
	if err != nil {
		return errs.Internal("DB_ADJUST_BUDGET", "Failed to settle the request", err)
	}
	return nil
}

func (r *PostgresRequestRepo) AlertedStep(ctx context.Context, month time.Time, limit int64) (int, error) {
	percent, err := r.queries(ctx).GetAlertedPercent(ctx, sqlcgen.GetAlertedPercentParams{Month: toDate(month), LimitMicros: limit})
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, nil
	}
	if err != nil {
		return 0, errs.Internal("DB_GET_BUDGET", "Failed to read the budget", err)
	}
	return int(percent), nil
}

func (r *PostgresRequestRepo) SetAlertedStep(ctx context.Context, month time.Time, limit int64, step int) error {
	err := r.queries(ctx).SetAlertedPercent(ctx, sqlcgen.SetAlertedPercentParams{
		Month:       toDate(month),
		LimitMicros: limit,
		Percent:     int16(max(0, min(100, step))), //nolint:gosec // held within the range
	})
	if err != nil {
		return errs.Internal("DB_ALERT_BUDGET", "Failed to change the budget", err)
	}
	return nil
}
