package uow

import "context"

// UnitOfWork defines an atomic transactional boundary for application use cases.
// All repositories sharing the passed context automatically enlist in the active transaction.
type UnitOfWork interface {
	WithinTransaction(ctx context.Context, fn func(ctx context.Context) error) error
}

// Noop is an in-memory/test UnitOfWork that executes fn directly without a database driver.
type Noop struct{}

func (Noop) WithinTransaction(ctx context.Context, fn func(ctx context.Context) error) error {
	return fn(ctx)
}
