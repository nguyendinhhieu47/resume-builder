//go:build integration

package infra

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func TestInvalidateSessions_RefusesEarlierRefreshTokens(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	users := NewPostgresUserRepo(pool)
	tokens := NewPostgresRefreshTokenRepo(pool)
	txManager := postgres.NewTxManager(pool)
	issuer := NewJWTTokenIssuer("test-secret-with-at-least-32-characters-0001")
	svc := app.NewService(app.Deps{UoW: txManager, Users: users, Tokens: tokens, Hasher: NewBcryptHasher(), Issuer: issuer})

	user, err := users.Create(ctx, domain.NewAnonymousUser())
	if err != nil {
		t.Fatalf("create user: %v", err)
	}
	if user.SessionsValidAfter != nil || user.EmailVerifiedAt != nil {
		t.Fatalf("new user must have no cutoff and no confirmed email, got %+v", user)
	}
	save := func(ctx context.Context, raw string) error {
		return tokens.Save(ctx, user.ID, uuid.New(), issuer.HashRefreshToken(raw), time.Now().Add(time.Hour))
	}
	if err := save(ctx, "earlier"); err != nil {
		t.Fatalf("save earlier: %v", err)
	}

	// The earlier token is deliberately not revoked: the cutoff alone must refuse it.
	var cutoff time.Time
	err = txManager.WithinTransaction(ctx, func(txCtx context.Context) error {
		var txErr error
		if cutoff, txErr = users.InvalidateSessions(txCtx, user.ID); txErr != nil {
			return txErr
		}
		// The column default is the transaction's start, which is before the cutoff.
		return tokens.SaveCreatedAt(txCtx, user.ID, uuid.New(), issuer.HashRefreshToken("new"), time.Now().Add(time.Hour), cutoff)
	})
	if err != nil {
		t.Fatalf("invalidate and save: %v", err)
	}

	got, err := users.GetByID(ctx, user.ID)
	if err != nil || got.SessionsValidAfter == nil || !got.SessionsValidAfter.Equal(cutoff) {
		t.Fatalf("stored cutoff = %v, %v; want %v", got.SessionsValidAfter, err, cutoff)
	}
	_, err = svc.Refresh(ctx, "earlier")
	if appErr, ok := errs.As(err); !ok || appErr.Code != "SESSION_EXPIRED" {
		t.Fatalf("earlier token: want SESSION_EXPIRED, got %v", err)
	}
	if _, err := svc.Refresh(ctx, "new"); err != nil {
		t.Fatalf("token saved with the cutoff as its creation time must work: %v", err)
	}
}

func TestInvalidateSessions_UnknownUserIsNotFound(t *testing.T) {
	users := NewPostgresUserRepo(pgtest.New(t))
	if _, err := users.InvalidateSessions(context.Background(), uuid.New()); !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("expected not found, got %v", err)
	}
}
