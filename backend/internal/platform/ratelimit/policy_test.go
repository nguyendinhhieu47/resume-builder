package ratelimit

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestPolicy_AllowsUpToLimitThenBlocks(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryStore()
	p := Policy{Name: "t", Limit: 2, Window: time.Minute}

	for i, want := range []bool{true, true, false} {
		got, err := p.Allow(ctx, store, "k")
		if err != nil {
			t.Fatalf("hit %d: %v", i, err)
		}
		if got != want {
			t.Fatalf("hit %d = %v, want %v", i, got, want)
		}
	}
	if ok, _ := p.Allow(ctx, store, "other"); !ok {
		t.Fatal("separate key should have its own quota")
	}
}

func TestPolicy_KeysArePrefixedByPolicyName(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryStore()
	a := Policy{Name: "a", Limit: 1, Window: time.Minute}
	b := Policy{Name: "b", Limit: 1, Window: time.Minute}

	if !a.Permit(ctx, store, "k") || !b.Permit(ctx, store, "k") {
		t.Fatal("different policies must not share counters for the same key")
	}
	if a.Permit(ctx, store, "k") {
		t.Fatal("second hit on policy a should be blocked")
	}
}

func TestPolicy_NewWindowResets(t *testing.T) {
	ctx := context.Background()
	store := NewMemoryStore()
	now := time.Unix(1_700_000_000, 0)
	p := Policy{Name: "t", Limit: 1, Window: time.Minute, nowFn: func() time.Time { return now }}

	if !p.Permit(ctx, store, "k") {
		t.Fatal("first hit should be allowed")
	}
	if p.Permit(ctx, store, "k") {
		t.Fatal("second hit in the same window should be blocked")
	}
	now = now.Add(time.Minute)
	if !p.Permit(ctx, store, "k") {
		t.Fatal("hit in the next window should be allowed")
	}
}

type failingStore struct{}

func (failingStore) Hit(context.Context, string, time.Duration, time.Time) (int, error) {
	return 0, errors.New("db down")
}

func TestPolicy_StoreErrorFailsOpen(t *testing.T) {
	p := Policy{Name: "t", Limit: 1, Window: time.Minute}
	ok, err := p.Allow(context.Background(), failingStore{}, "k")
	if !ok {
		t.Fatal("store error must fail open")
	}
	if err == nil {
		t.Fatal("store error should still be returned to the caller")
	}
}

func TestPolicy_NilStoreOrZeroLimitDisables(t *testing.T) {
	ctx := context.Background()
	if !(Policy{Name: "t", Limit: 1, Window: time.Minute}).Permit(ctx, nil, "k") {
		t.Fatal("nil store should allow")
	}
	if !(Policy{Name: "t"}).Permit(ctx, NewMemoryStore(), "k") {
		t.Fatal("zero-limit policy should allow")
	}
}
