// Package idempotency makes create-style POSTs safe to retry: a request that
// carries an Idempotency-Key is executed once and later replays get the stored
// response.
package idempotency

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/idempotency/sqlcgen"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
)

// StaleClaimAfter is how long an in-progress claim blocks retries. It exceeds
// the 300 s function limit, so an older claim belongs to a dead instance and a
// retry with the same request hash may take it over.
const StaleClaimAfter = 5 * time.Minute

// Record is what is stored for a key. StatusCode 0 means the request was
// claimed and has not finished yet.
type Record struct {
	RequestHash []byte
	StatusCode  int
	Body        []byte
	ContentType string
}

// Store persists idempotency records.
type Store interface {
	// Claim atomically registers key for the user. When it is already
	// registered it returns claimed=false and the existing record.
	Claim(ctx context.Context, userID uuid.UUID, key string, requestHash []byte) (claimed bool, existing Record, err error)
	// Complete stores the response of the claimed request.
	Complete(ctx context.Context, userID uuid.UUID, key string, rec Record) error
	// Release removes a claim so the client may retry with the same key.
	Release(ctx context.Context, userID uuid.UUID, key string) error
	// DeleteOlderThan removes records created before cutoff (maintenance job).
	DeleteOlderThan(ctx context.Context, cutoff time.Time) (int64, error)
}

// PGStore is the Postgres-backed Store.
type PGStore struct {
	pool *pgxpool.Pool
	q    *sqlcgen.Queries
}

var _ Store = (*PGStore)(nil)

// NewPGStore returns a Store backed by the idempotency_keys table.
func NewPGStore(pool *pgxpool.Pool) *PGStore {
	return &PGStore{pool: pool, q: sqlcgen.New(pool)}
}

// Claim inserts the key with status 0. Losing the insert race returns the
// winner's record; a stale in-progress claim with the same hash is taken over.
func (s *PGStore) Claim(ctx context.Context, userID uuid.UUID, key string, requestHash []byte) (bool, Record, error) {
	// The row can vanish between the failed insert and the read (a 5xx
	// release), so retry the pair once.
	for range 2 {
		n, err := s.q.ClaimKey(ctx, sqlcgen.ClaimKeyParams{UserID: userID, Key: key, RequestHash: requestHash, StaleBefore: time.Now().Add(-StaleClaimAfter)})
		if err != nil {
			return false, Record{}, fmt.Errorf("claim idempotency key: %w", err)
		}
		if n == 1 {
			return true, Record{}, nil
		}
		row, err := s.q.GetKey(ctx, sqlcgen.GetKeyParams{UserID: userID, Key: key})
		if errors.Is(err, pgx.ErrNoRows) {
			continue
		}
		if err != nil {
			return false, Record{}, fmt.Errorf("read idempotency key: %w", err)
		}
		return false, Record{
			RequestHash: row.RequestHash,
			StatusCode:  int(row.StatusCode),
			Body:        row.ResponseBody,
			ContentType: row.ContentType,
		}, nil
	}
	return false, Record{}, errors.New("claim idempotency key: record kept disappearing")
}

// Complete stores the finished response.
func (s *PGStore) Complete(ctx context.Context, userID uuid.UUID, key string, rec Record) error {
	err := s.q.CompleteKey(ctx, sqlcgen.CompleteKeyParams{
		UserID:       userID,
		Key:          key,
		StatusCode:   int32(rec.StatusCode), //nolint:gosec // HTTP status codes fit in int32
		ResponseBody: rec.Body,
		ContentType:  rec.ContentType,
	})
	if err != nil {
		return fmt.Errorf("complete idempotency key: %w", err)
	}
	return nil
}

// Release deletes the claim.
func (s *PGStore) Release(ctx context.Context, userID uuid.UUID, key string) error {
	if err := s.q.ReleaseKey(ctx, sqlcgen.ReleaseKeyParams{UserID: userID, Key: key}); err != nil {
		return fmt.Errorf("release idempotency key: %w", err)
	}
	return nil
}

// DeleteByUser removes every record of the user, stored responses included. It
// joins the transaction of ctx, so that account deletion is all or nothing.
func (s *PGStore) DeleteByUser(ctx context.Context, userID uuid.UUID) error {
	if err := sqlcgen.New(postgres.Executor(ctx, s.pool)).DeleteKeysByUser(ctx, userID); err != nil {
		return fmt.Errorf("delete idempotency keys of a user: %w", err)
	}
	return nil
}

// DeleteOlderThan removes records created before cutoff and returns the count.
func (s *PGStore) DeleteOlderThan(ctx context.Context, cutoff time.Time) (int64, error) {
	n, err := s.q.DeleteKeysBefore(ctx, cutoff)
	if err != nil {
		return 0, fmt.Errorf("delete expired idempotency keys: %w", err)
	}
	return n, nil
}
