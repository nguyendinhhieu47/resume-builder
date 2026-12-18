package uow

import (
	"context"

	"github.com/google/uuid"
)

// UnitOfWork defines an atomic transactional boundary for application use cases.
// All repositories sharing the passed context automatically enlist in the active transaction.
type UnitOfWork interface {
	// WithinTransaction runs fn in a transaction with the connection's own
	// privileges. Use it for system paths that work across users.
	WithinTransaction(ctx context.Context, fn func(ctx context.Context) error) error
	// WithinUserTransaction runs fn in a transaction restricted to userID's
	// rows (Postgres row-level security). Every user-facing use case, reads
	// included, goes through it. Nested calls must carry the same user.
	WithinUserTransaction(ctx context.Context, userID uuid.UUID, fn func(ctx context.Context) error) error
}

// InUserTransaction runs fn through u.WithinUserTransaction and returns its
// result, for use cases that only read or return one value.
func InUserTransaction[T any](ctx context.Context, u UnitOfWork, userID uuid.UUID, fn func(ctx context.Context) (T, error)) (T, error) {
	var out T
	err := u.WithinUserTransaction(ctx, userID, func(txCtx context.Context) error {
		var fnErr error
		out, fnErr = fn(txCtx)
		return fnErr
	})
	if err != nil {
		var zero T
		return zero, err
	}
	return out, nil
}

// Noop is an in-memory/test UnitOfWork that executes fn directly without a database driver.
type Noop struct{}

func (Noop) WithinTransaction(ctx context.Context, fn func(ctx context.Context) error) error {
	return fn(ctx)
}

func (Noop) WithinUserTransaction(ctx context.Context, _ uuid.UUID, fn func(ctx context.Context) error) error {
	return fn(ctx)
}
