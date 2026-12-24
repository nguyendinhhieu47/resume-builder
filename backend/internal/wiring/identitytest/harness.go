//go:build integration

// Package identitytest gives identity's application tests the real Postgres
// adapters. It lives in wiring because app packages, their tests included, may
// not import platform packages.
package identitytest

import (
	"context"
	"testing"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/infra"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

// Harness holds the adapters of a fresh migrated database.
type Harness struct {
	UoW    uow.UnitOfWork
	Users  domain.UserRepository
	Tokens domain.RefreshTokenRepository
	Hasher domain.PasswordHasher
	Issuer domain.TokenIssuer

	Challenges domain.ChallengeRepository
	Codes      domain.CodeHasher
	Usernames  domain.UsernameRepository
	CodeCount  domain.CodeCounter
	// DBNow reads the database clock, which may differ from the test's.
	DBNow func(ctx context.Context) (time.Time, error)
}

// New starts from an empty database. It needs Docker.
func New(t *testing.T) Harness {
	t.Helper()
	pool := pgtest.New(t)
	const secret = "test-secret-with-at-least-32-characters-0001"
	return Harness{
		UoW:    postgres.NewTxManager(pool),
		Users:  infra.NewPostgresUserRepo(pool),
		Tokens: infra.NewPostgresRefreshTokenRepo(pool),
		Hasher: infra.NewBcryptHasher(),
		Issuer: infra.NewJWTTokenIssuer(secret),

		Challenges: infra.NewPostgresChallengeRepo(pool),
		Codes:      infra.NewCodeHasher(secret),
		Usernames:  infra.NewPostgresUsernameRepo(pool),
		CodeCount:  infra.NewCodeCounter(ratelimit.NewPGStore(pool)),
		DBNow: func(ctx context.Context) (now time.Time, err error) {
			err = pool.QueryRow(ctx, "SELECT clock_timestamp()").Scan(&now)
			return now, err
		},
	}
}
