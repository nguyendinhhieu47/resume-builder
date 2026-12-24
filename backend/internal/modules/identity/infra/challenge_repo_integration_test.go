//go:build integration

package infra

import (
	"context"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func newChallengeFixture(t *testing.T) (*PostgresChallengeRepo, domain.Challenge) {
	t.Helper()
	pool := pgtest.New(t)
	user, err := NewPostgresUserRepo(pool).Create(context.Background(), domain.NewAnonymousUser())
	if err != nil {
		t.Fatalf("create user: %v", err)
	}
	now := time.Now().UTC().Truncate(time.Microsecond)
	return NewPostgresChallengeRepo(pool), domain.Challenge{
		UserID:    user.ID,
		Purpose:   domain.PurposeVerifyEmail,
		ID:        uuid.New(),
		Email:     "an@example.com",
		CodeHash:  "hash",
		SentAt:    now,
		ExpiresAt: now.Add(domain.CodeTTL),
	}
}

func start(t *testing.T, repo *PostgresChallengeRepo, c domain.Challenge) {
	t.Helper()
	if _, ok, err := repo.Start(context.Background(), c, c.SentAt.Add(-domain.CodeCooldown)); !ok || err != nil {
		t.Fatalf("start = %v, %v", ok, err)
	}
}

// parallel runs fn n times at once and counts how often it returned true.
func parallel(n int, fn func() bool) int {
	var wg sync.WaitGroup
	var yes atomic.Int64
	gate := make(chan struct{})
	for range n {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-gate
			if fn() {
				yes.Add(1)
			}
		}()
	}
	close(gate)
	wg.Wait()
	return int(yes.Load())
}

func TestChallengeSpendAttempt_ParallelGuessesStopAtFive(t *testing.T) {
	repo, c := newChallengeFixture(t)
	start(t, repo, c)

	spent := parallel(20, func() bool {
		got, err := repo.SpendAttempt(context.Background(), c.UserID, c.Purpose, c.SentAt)
		if err != nil && !errs.IsKind(err, errs.KindNotFound) {
			t.Errorf("spend: %v", err)
		}
		return err == nil && got.ID == c.ID
	})
	if spent != 5 {
		t.Fatalf("spent %d attempts, want 5", spent)
	}
	got, err := repo.Get(context.Background(), c.UserID, c.Purpose)
	if err != nil || got.Attempts != 5 {
		t.Fatalf("attempts = %d, %v", got.Attempts, err)
	}
}

func TestChallengeConsume_OnlyOnce(t *testing.T) {
	repo, c := newChallengeFixture(t)
	start(t, repo, c)

	won := parallel(2, func() bool {
		ok, err := repo.Consume(context.Background(), c.UserID, c.Purpose, c.ID, c.SentAt)
		if err != nil {
			t.Errorf("consume: %v", err)
		}
		return ok
	})
	if won != 1 {
		t.Fatalf("%d consumes succeeded, want 1", won)
	}
	if _, err := repo.SpendAttempt(context.Background(), c.UserID, c.Purpose, c.SentAt); !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("a used code is not live, got %v", err)
	}
}

func TestChallengeStart_ParallelRequestsSendOnce(t *testing.T) {
	repo, c := newChallengeFixture(t)

	// Once on an empty table, once over an earlier code past its cooldown.
	for i, at := range []time.Time{c.SentAt, c.SentAt.Add(domain.CodeCooldown)} {
		started := parallel(2, func() bool {
			next := c
			next.ID, next.SentAt = uuid.New(), at
			prev, ok, err := repo.Start(context.Background(), next, at.Add(-domain.CodeCooldown))
			if err != nil {
				t.Errorf("start: %v", err)
			}
			if !ok && !prev.SentAt.Equal(at) {
				t.Errorf("refused start must report the code that blocked it, got sent at %v", prev.SentAt)
			}
			return ok
		})
		if started != 1 {
			t.Fatalf("round %d: %d starts succeeded, want 1", i, started)
		}
	}
}

func TestChallengeRepo_ReplaceGetDeleteAndExpiry(t *testing.T) {
	ctx := context.Background()
	repo, c := newChallengeFixture(t)
	if _, err := repo.Get(ctx, c.UserID, c.Purpose); !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("get before start: %v", err)
	}
	start(t, repo, c)
	if _, err := repo.SpendAttempt(ctx, c.UserID, c.Purpose, c.ExpiresAt); !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("expired at the expiry instant, got %v", err)
	}
	if _, err := repo.SpendAttempt(ctx, c.UserID, c.Purpose, c.SentAt); err != nil {
		t.Fatalf("spend: %v", err)
	}
	if _, err := repo.Consume(ctx, c.UserID, c.Purpose, c.ID, c.SentAt); err != nil {
		t.Fatalf("consume: %v", err)
	}

	// Exactly the cooldown later the new code replaces the used one, fresh.
	next := c
	next.ID, next.Email, next.CodeHash = uuid.New(), "moi@example.com", "hash2"
	next.SentAt, next.ExpiresAt = c.SentAt.Add(domain.CodeCooldown), c.ExpiresAt.Add(domain.CodeCooldown)
	start(t, repo, next)
	got, err := repo.Get(ctx, c.UserID, c.Purpose)
	if err != nil {
		t.Fatalf("get: %v", err)
	}
	if got.ID != next.ID || got.Email != next.Email || got.CodeHash != next.CodeHash || got.Attempts != 0 ||
		got.ConsumedAt != nil || !got.SentAt.Equal(next.SentAt) || !got.ExpiresAt.Equal(next.ExpiresAt) {
		t.Fatalf("got %+v, want %+v", got, next)
	}
	if ok, err := repo.Consume(ctx, c.UserID, c.Purpose, c.ID, c.SentAt); ok || err != nil {
		t.Fatalf("the replaced code must not be consumable: %v, %v", ok, err)
	}

	// Deleting the old id leaves the new code alone.
	if err := repo.Delete(ctx, c.UserID, c.Purpose, c.ID); err != nil {
		t.Fatalf("delete old: %v", err)
	}
	if _, err := repo.Get(ctx, c.UserID, c.Purpose); err != nil {
		t.Fatalf("new code gone: %v", err)
	}

	if n, err := repo.DeleteExpired(ctx, next.ExpiresAt); n != 0 || err != nil {
		t.Fatalf("delete expired too early = %d, %v", n, err)
	}
	if n, err := repo.DeleteExpired(ctx, next.ExpiresAt.Add(time.Second)); n != 1 || err != nil {
		t.Fatalf("delete expired = %d, %v", n, err)
	}

	start(t, repo, next)
	if err := repo.Delete(ctx, c.UserID, c.Purpose, next.ID); err != nil {
		t.Fatalf("delete: %v", err)
	}
	if _, err := repo.Get(ctx, c.UserID, c.Purpose); !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("get after delete: %v", err)
	}
}
