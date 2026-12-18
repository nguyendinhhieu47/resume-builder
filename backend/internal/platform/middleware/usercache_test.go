package middleware

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestCachedUserExists_CachesPositiveWithinTTL(t *testing.T) {
	calls := 0
	base := func(context.Context, uuid.UUID) (bool, error) { calls++; return true, nil }
	clock := time.Unix(1000, 0)
	check := CachedUserExists(base, 30*time.Second, 10, func() time.Time { return clock })
	id := uuid.New()

	for range 3 {
		ok, err := check(context.Background(), id)
		if err != nil || !ok {
			t.Fatalf("got %v, %v", ok, err)
		}
	}
	if calls != 1 {
		t.Fatalf("expected 1 underlying call within TTL, got %d", calls)
	}
	clock = clock.Add(31 * time.Second)
	if _, _ = check(context.Background(), id); calls != 2 {
		t.Fatalf("expected re-check after TTL, got %d calls", calls)
	}
}

func TestCachedUserExists_DoesNotCacheNegative(t *testing.T) {
	calls := 0
	answer, err := false, error(nil)
	base := func(context.Context, uuid.UUID) (bool, error) { calls++; return answer, err }
	check := CachedUserExists(base, 30*time.Second, 10, time.Now)
	id := uuid.New()

	if ok, _ := check(context.Background(), id); ok {
		t.Fatal("expected false")
	}
	err = errors.New("db down")
	if _, e := check(context.Background(), id); e == nil {
		t.Fatal("expected error")
	}
	answer, err = true, nil
	if ok, _ := check(context.Background(), id); !ok {
		t.Fatal("expected true after negative/error not cached")
	}
	if calls != 3 {
		t.Fatalf("expected 3 underlying calls, got %d", calls)
	}
}

func TestCachedUserExists_BoundedEntries(t *testing.T) {
	base := func(context.Context, uuid.UUID) (bool, error) { return true, nil }
	check := CachedUserExists(base, time.Minute, 2, time.Now)
	for range 10 {
		if _, err := check(context.Background(), uuid.New()); err != nil {
			t.Fatal(err)
		}
	}
}
