package ratelimit

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit/sqlcgen"
)

// PGStore is a Store backed by the rate_limit_counters table, so every
// serverless instance sees the same counts.
type PGStore struct {
	q *sqlcgen.Queries
}

// NewPGStore returns a Postgres-backed Store.
func NewPGStore(pool *pgxpool.Pool) *PGStore {
	return &PGStore{q: sqlcgen.New(pool)}
}

// Hit upserts the counter for the window containing now in a single statement.
func (s *PGStore) Hit(ctx context.Context, key string, window time.Duration, now time.Time) (int, error) {
	count, err := s.q.HitCounter(ctx, sqlcgen.HitCounterParams{
		Key:         key,
		WindowStart: now.Truncate(window),
	})
	if err != nil {
		return 0, fmt.Errorf("rate limit hit: %w", err)
	}
	return int(count), nil
}

// DeleteBefore removes counters whose window started before cutoff and returns
// how many rows were deleted. The maintenance job calls it.
func (s *PGStore) DeleteBefore(ctx context.Context, cutoff time.Time) (int64, error) {
	n, err := s.q.DeleteCountersBefore(ctx, cutoff)
	if err != nil {
		return 0, fmt.Errorf("delete expired rate limit counters: %w", err)
	}
	return n, nil
}
