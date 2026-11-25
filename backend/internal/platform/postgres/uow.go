package postgres

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

// DBTX abstracts query execution across both *pgxpool.Pool and pgx.Tx.
type DBTX interface {
	Exec(ctx context.Context, sql string, arguments ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

type txKey struct{}

// TxManager implements uow.UnitOfWork backed by PostgreSQL transactions (with SAVEPOINT support for nested calls).
type TxManager struct {
	pool *pgxpool.Pool
}

var _ uow.UnitOfWork = (*TxManager)(nil)

func NewTxManager(pool *pgxpool.Pool) *TxManager {
	return &TxManager{pool: pool}
}

// WithinTransaction starts a new transaction or a nested SAVEPOINT if a transaction already exists in ctx.
// Commits when fn returns nil; rolls back on error or panic (and re-panics).
func (m *TxManager) WithinTransaction(ctx context.Context, fn func(ctx context.Context) error) (err error) {
	if m.pool == nil {
		return errors.New("database pool is not initialized")
	}

	var tx pgx.Tx
	if parentTx, ok := ctx.Value(txKey{}).(pgx.Tx); ok {
		// pgx.Tx.Begin creates a PostgreSQL SAVEPOINT pseudo-nested transaction.
		tx, err = parentTx.Begin(ctx)
	} else {
		tx, err = m.pool.Begin(ctx)
	}
	if err != nil {
		return fmt.Errorf("begin transaction: %w", err)
	}

	defer func() {
		if p := recover(); p != nil {
			_ = tx.Rollback(ctx)
			panic(p)
		}
		if err != nil {
			_ = tx.Rollback(ctx)
		}
	}()

	txCtx := context.WithValue(ctx, txKey{}, tx)
	if err = fn(txCtx); err != nil {
		return err
	}

	if commitErr := tx.Commit(ctx); commitErr != nil {
		err = fmt.Errorf("commit transaction: %w", commitErr)
		return err
	}
	return nil
}

// Executor returns the active pgx.Tx from ctx when inside a UnitOfWork, or falls back to the connection pool.
func Executor(ctx context.Context, pool *pgxpool.Pool) DBTX {
	if tx, ok := ctx.Value(txKey{}).(pgx.Tx); ok {
		return tx
	}
	return pool
}

// IsUniqueViolation reports whether err is a PostgreSQL 23505 unique_violation.
func IsUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}

// ConnectWithRetry establishes and verifies a PostgreSQL connection pool with bounded backoff.
func ConnectWithRetry(ctx context.Context, databaseURL string, maxAttempts int) (*pgxpool.Pool, error) {
	if maxAttempts <= 0 {
		maxAttempts = 10
	}
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		return nil, fmt.Errorf("create pgx pool: %w", err)
	}

	var lastErr error
	for attempt := 1; attempt <= maxAttempts; attempt++ {
		pingCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
		lastErr = pool.Ping(pingCtx)
		cancel()
		if lastErr == nil {
			return pool, nil
		}
		select {
		case <-ctx.Done():
			pool.Close()
			return nil, ctx.Err()
		case <-time.After(time.Duration(attempt) * 500 * time.Millisecond):
		}
	}

	pool.Close()
	return nil, fmt.Errorf("postgres unreachable after %d attempts: %w", maxAttempts, lastErr)
}
