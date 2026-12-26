//go:build integration

package infra

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func TestConsume_ReturnsPreviousConsumedAt(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	users := NewPostgresUserRepo(pool)
	tokens := NewPostgresRefreshTokenRepo(pool)

	user, err := users.Create(ctx, domain.NewAnonymousUser())
	if err != nil {
		t.Fatalf("create user: %v", err)
	}
	family := uuid.New()
	now := time.Now().UTC().Truncate(time.Microsecond)
	if err := tokens.Save(ctx, user.ID, family, "hash-1", now.Add(time.Hour)); err != nil {
		t.Fatalf("save: %v", err)
	}

	first, err := tokens.Consume(ctx, "hash-1", now)
	if err != nil {
		t.Fatalf("first consume: %v", err)
	}
	if first.PreviouslyConsumedAt != nil {
		t.Fatalf("first use must report nil previous consumed_at, got %v", first.PreviouslyConsumedAt)
	}
	if first.UserID != user.ID || first.FamilyID != family {
		t.Fatalf("unexpected consumed token %+v", first)
	}

	second, err := tokens.Consume(ctx, "hash-1", now.Add(5*time.Second))
	if err != nil {
		t.Fatalf("second consume: %v", err)
	}
	if second.PreviouslyConsumedAt == nil || !second.PreviouslyConsumedAt.Equal(now) {
		t.Fatalf("replay must report first-use time %v, got %v", now, second.PreviouslyConsumedAt)
	}

	third, err := tokens.Consume(ctx, "hash-1", now.Add(time.Minute))
	if err != nil {
		t.Fatalf("third consume: %v", err)
	}
	if third.PreviouslyConsumedAt == nil || !third.PreviouslyConsumedAt.Equal(now) {
		t.Fatalf("consumed_at must stay at first use, got %v", third.PreviouslyConsumedAt)
	}
}

func TestConsume_ExpiredOrMissingIsNotFound(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	users := NewPostgresUserRepo(pool)
	tokens := NewPostgresRefreshTokenRepo(pool)

	user, err := users.Create(ctx, domain.NewAnonymousUser())
	if err != nil {
		t.Fatalf("create user: %v", err)
	}
	now := time.Now().UTC()
	if err := tokens.Save(ctx, user.ID, uuid.New(), "expired", now.Add(-time.Hour)); err != nil {
		t.Fatalf("save: %v", err)
	}
	for _, hash := range []string{"expired", "missing"} {
		if _, err := tokens.Consume(ctx, hash, now); !errs.IsKind(err, errs.KindNotFound) {
			t.Fatalf("%s: expected not found, got %v", hash, err)
		}
	}
}

func TestDeleteExpired(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	users := NewPostgresUserRepo(pool)
	tokens := NewPostgresRefreshTokenRepo(pool)

	user, err := users.Create(ctx, domain.NewAnonymousUser())
	if err != nil {
		t.Fatalf("create user: %v", err)
	}
	now := time.Now().UTC()
	if err := tokens.Save(ctx, user.ID, uuid.New(), "old", now.Add(-time.Hour)); err != nil {
		t.Fatalf("save old: %v", err)
	}
	if err := tokens.Save(ctx, user.ID, uuid.New(), "live", now.Add(time.Hour)); err != nil {
		t.Fatalf("save live: %v", err)
	}
	n, err := tokens.DeleteExpired(ctx, now)
	if err != nil || n != 1 {
		t.Fatalf("expected 1 deleted, got %d, %v", n, err)
	}
	if _, err := tokens.Consume(ctx, "live", now); err != nil {
		t.Fatalf("live token must survive: %v", err)
	}
}

func TestRevokeAllByToken_EndsEverySessionOfItsUserOnly(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	users, tokens := NewPostgresUserRepo(pool), NewPostgresRefreshTokenRepo(pool)
	now := time.Now().UTC()
	save := func(hashes ...string) {
		t.Helper()
		user, err := users.Create(ctx, domain.NewAnonymousUser())
		if err != nil {
			t.Fatal(err)
		}
		for _, hash := range hashes {
			if err := tokens.Save(ctx, user.ID, uuid.New(), hash, now.Add(time.Hour)); err != nil {
				t.Fatal(err)
			}
		}
	}
	save("mine-1", "mine-2")
	save("theirs")
	// A token that was already exchanged still ends the session.
	if _, err := tokens.Consume(ctx, "mine-1", now); err != nil {
		t.Fatal(err)
	}
	for i, want := range []bool{true, false} {
		if ok, err := tokens.RevokeAllByToken(ctx, "mine-1"); err != nil || ok != want {
			t.Fatalf("call %d = %v, %v; want %v", i, ok, err, want)
		}
	}
	if _, err := tokens.Consume(ctx, "mine-2", now); !errs.IsKind(err, errs.KindNotFound) {
		t.Errorf("the other session still works: %v", err)
	}
	if _, err := tokens.Consume(ctx, "theirs", now); err != nil {
		t.Errorf("another user was signed out: %v", err)
	}
}

func TestDeleteAnonymousInactive_GoesOnPastOneBatch(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	users := NewPostgresUserRepo(pool)
	const stale = guestCleanupBatch + 5
	if _, err := pool.Exec(ctx, `INSERT INTO users (email, username, password_hash, name, role, is_anonymous, last_seen_at)
		SELECT 'g' || n || '@guest.invalid', 'guest-' || n, '', 'Guest', 'guest', TRUE, now() - interval '100 days'
		FROM generate_series(1, $1::int) AS n`, stale); err != nil {
		t.Fatal(err)
	}
	fresh, err := users.Create(ctx, domain.NewAnonymousUser())
	if err != nil {
		t.Fatal(err)
	}
	if n, err := users.DeleteAnonymousInactive(ctx, time.Now().Add(-90*24*time.Hour)); err != nil || n != stale {
		t.Fatalf("deleted %d, %v; want %d", n, err, stale)
	}
	if _, err := users.GetByID(ctx, fresh.ID); err != nil {
		t.Errorf("an active guest is gone: %v", err)
	}
}
