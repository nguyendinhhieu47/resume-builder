package ratelimit

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit/sqlcgen"
)

// PGStore is a Store backed by the rate_limit_counters table, so every
// serverless instance sees the same counts.
type PGStore struct {
	pool *pgxpool.Pool
}

// NewPGStore returns a Postgres-backed Store.
func NewPGStore(pool *pgxpool.Pool) *PGStore {
	return &PGStore{pool: pool}
}

// queries runs in ctx's transaction when there is one.
func (s *PGStore) queries(ctx context.Context) *sqlcgen.Queries {
	return sqlcgen.New(postgres.Executor(ctx, s.pool))
}

// Hit upserts the counter for the window containing now in a single statement.
// Inside a transaction the counter stays locked until it ends, and a rollback
// takes the hit back.
func (s *PGStore) Hit(ctx context.Context, key string, window time.Duration, now time.Time) (int, error) {
	count, err := s.queries(ctx).HitCounter(ctx, sqlcgen.HitCounterParams{
		Key:         key,
		WindowStart: now.Truncate(window),
	})
	if err != nil {
		return 0, fmt.Errorf("rate limit hit: %w", err)
	}
	return int(count), nil
}

// Count reads the counter for the window containing now without adding to it.
func (s *PGStore) Count(ctx context.Context, key string, window time.Duration, now time.Time) (int, error) {
	count, err := s.queries(ctx).GetCounter(ctx, sqlcgen.GetCounterParams{
		Key:         key,
		WindowStart: now.Truncate(window),
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, nil
	}
	if err != nil {
		return 0, fmt.Errorf("rate limit count: %w", err)
	}
	return int(count), nil
}

// DeleteBefore removes counters whose window started before cutoff and returns
// how many rows were deleted. The maintenance job calls it.
func (s *PGStore) DeleteBefore(ctx context.Context, cutoff time.Time) (int64, error) {
	n, err := s.queries(ctx).DeleteCountersBefore(ctx, cutoff)
	if err != nil {
		return 0, fmt.Errorf("delete expired rate limit counters: %w", err)
	}
	return n, nil
}
