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

	for range 2 {
		if ok, _ := check(context.Background(), id); ok {
			t.Fatal("expected false")
		}
	}
	if calls != 2 {
		t.Fatalf("expected false to hit the lookup both times, got %d calls", calls)
	}
	calls = 0
	err = errors.New("db down")
	if _, e := check(context.Background(), id); e == nil {
		t.Fatal("expected error")
	}
	answer, err = true, nil
	if ok, _ := check(context.Background(), id); !ok {
		t.Fatal("expected true after negative/error not cached")
	}
	if calls != 2 {
		t.Fatalf("expected error and later success to hit the lookup, got %d calls", calls)
	}
}

func TestCachedUserExists_BoundedEntries(t *testing.T) {
	calls := 0
	base := func(context.Context, uuid.UUID) (bool, error) { calls++; return true, nil }
	clock := time.Unix(1000, 0)
	c := newUserCache(base, time.Minute, 2, func() time.Time { return clock })
	ids := []uuid.UUID{uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()}

	for _, id := range ids {
		if _, err := c.exists(context.Background(), id); err != nil {
			t.Fatal(err)
		}
		if n := c.size(); n > 2 {
			t.Fatalf("cache holds %d entries, cap is 2", n)
		}
	}
	if calls != len(ids) {
		t.Fatalf("expected one lookup per distinct user, got %d", calls)
	}

	// ids[0] was evicted when the cache filled, so it needs a fresh lookup.
	before := calls
	if _, err := c.exists(context.Background(), ids[0]); err != nil {
		t.Fatal(err)
	}
	if calls != before+1 {
		t.Fatalf("expected evicted user to be looked up again, calls %d -> %d", before, calls)
	}

	// Expired entries are purged first, so live ones survive a full cache.
	clock = clock.Add(2 * time.Minute)
	if _, err := c.exists(context.Background(), ids[1]); err != nil {
		t.Fatal(err)
	}
	if n := c.size(); n != 1 {
		t.Fatalf("expected expired entries purged leaving 1, got %d", n)
	}
}
