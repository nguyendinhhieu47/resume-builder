package infra

import (
	"context"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/infra/sqlcgen"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type PostgresUsernameRepo struct {
	pool *pgxpool.Pool
}

var _ domain.UsernameRepository = (*PostgresUsernameRepo)(nil)

func NewPostgresUsernameRepo(pool *pgxpool.Pool) *PostgresUsernameRepo {
	return &PostgresUsernameRepo{pool: pool}
}

func (r *PostgresUsernameRepo) Lock(ctx context.Context, usernames ...string) error {
	q := sqlcgen.New(postgres.Executor(ctx, r.pool))
	// Sorted, so that two requests for the same names cannot deadlock.
	for _, name := range slices.Sorted(slices.Values(usernames)) {
		if err := q.LockUsername(ctx, name); err != nil {
			return errs.Internal("DB_LOCK_USERNAME", "Failed to change the username", err)
		}
	}
	return nil
}

func (r *PostgresUsernameRepo) HeldByOther(ctx context.Context, username string, userID uuid.UUID) (bool, error) {
	held, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).UsernameHeldByOther(ctx, sqlcgen.UsernameHeldByOtherParams{
		Username: username,
		UserID:   userID,
	})
	if err != nil {
		return false, errs.Internal("DB_CHECK_USERNAME", "Failed to check the username", err)
	}
	return held, nil
}

func (r *PostgresUsernameRepo) ReleasedBy(ctx context.Context, userID uuid.UUID, username string) (bool, error) {
	released, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).UsernameReleasedBy(ctx, sqlcgen.UsernameReleasedByParams{
		Username: username,
		UserID:   userID,
	})
	if err != nil {
		return false, errs.Internal("DB_CHECK_USERNAME", "Failed to check the username", err)
	}
	return released, nil
}

func (r *PostgresUsernameRepo) CountReleased(ctx context.Context, userID uuid.UUID, since time.Time, except string) (int, error) {
	n, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).CountReleasedUsernames(ctx, sqlcgen.CountReleasedUsernamesParams{
		UserID:         userID,
		Since:          since,
		ExceptUsername: except,
	})
	if err != nil {
		return 0, errs.Internal("DB_COUNT_USERNAMES", "Failed to check the username", err)
	}
	return int(n), nil
}

func (r *PostgresUsernameRepo) Release(ctx context.Context, userID uuid.UUID, username string, at time.Time) error {
	err := sqlcgen.New(postgres.Executor(ctx, r.pool)).ReleaseUsername(ctx, sqlcgen.ReleaseUsernameParams{
		Username:   username,
		UserID:     userID,
		ReleasedAt: at,
	})
	if err != nil {
		return errs.Internal("DB_RELEASE_USERNAME", "Failed to change the username", err)
	}
	return nil
}
