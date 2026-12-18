//go:build integration

package idempotency_test

import (
	"context"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/idempotency"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
)

func TestStore_ClaimIsAtomic(t *testing.T) {
	ctx := context.Background()
	store := idempotency.NewPGStore(pgtest.New(t))
	user := uuid.New()

	const racers = 8
	var wins atomic.Int32
	var wg sync.WaitGroup
	for range racers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			claimed, _, err := store.Claim(ctx, user, "k1", []byte("hash"))
			if err != nil {
				t.Error(err)
				return
			}
			if claimed {
				wins.Add(1)
			}
		}()
	}
	wg.Wait()
	if wins.Load() != 1 {
		t.Fatalf("winners = %d, want exactly 1", wins.Load())
	}

	claimed, existing, err := store.Claim(ctx, user, "k1", []byte("hash"))
	if err != nil || claimed {
		t.Fatalf("second claim = %v, %v", claimed, err)
	}
	if existing.StatusCode != 0 {
		t.Fatalf("in-progress status = %d, want 0", existing.StatusCode)
	}

	rec := idempotency.Record{StatusCode: 201, Body: []byte(`{"id":1}`), ContentType: "application/json"}
	if err := store.Complete(ctx, user, "k1", rec); err != nil {
		t.Fatal(err)
	}
	_, existing, err = store.Claim(ctx, user, "k1", []byte("hash"))
	if err != nil {
		t.Fatal(err)
	}
	if existing.StatusCode != 201 || string(existing.Body) != `{"id":1}` || existing.ContentType != "application/json" || string(existing.RequestHash) != "hash" {
		t.Fatalf("stored record = %+v", existing)
	}

	// Keys are scoped per user.
	if claimed, _, err := store.Claim(ctx, uuid.New(), "k1", []byte("hash")); err != nil || !claimed {
		t.Fatalf("other user claim = %v, %v", claimed, err)
	}
}

func TestStore_ReleaseAndDeleteOlderThan(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	store := idempotency.NewPGStore(pool)
	user := uuid.New()

	if _, _, err := store.Claim(ctx, user, "a", []byte("h")); err != nil {
		t.Fatal(err)
	}
	if err := store.Release(ctx, user, "a"); err != nil {
		t.Fatal(err)
	}
	if claimed, _, err := store.Claim(ctx, user, "a", []byte("h")); err != nil || !claimed {
		t.Fatalf("claim after release = %v, %v", claimed, err)
	}

	if _, err := pool.Exec(ctx, "UPDATE idempotency_keys SET created_at = now() - interval '48 hours'"); err != nil {
		t.Fatal(err)
	}
	if _, _, err := store.Claim(ctx, user, "fresh", []byte("h")); err != nil {
		t.Fatal(err)
	}
	n, err := store.DeleteOlderThan(ctx, time.Now().Add(-24*time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if n != 1 {
		t.Fatalf("deleted = %d, want 1", n)
	}
}
