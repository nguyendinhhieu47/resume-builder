package middleware

import (
	"context"
	"sync"
	"time"

	"github.com/google/uuid"
)

type userCache struct {
	check      UserExistsChecker
	ttl        time.Duration
	maxEntries int
	now        func() time.Time

	mu      sync.Mutex
	entries map[uuid.UUID]time.Time
}

// CachedUserExists wraps check with a per-instance cache of positive answers.
// Only "exists" results are cached, for at most ttl; false and errors always
// hit the underlying check. The cache is a pure optimisation: a deleted user
// is rejected at the latest ttl after deletion, and an instance with a cold
// cache behaves exactly like the unwrapped checker.
func CachedUserExists(check UserExistsChecker, ttl time.Duration, maxEntries int, now func() time.Time) UserExistsChecker {
	return newUserCache(check, ttl, maxEntries, now).exists
}

func newUserCache(check UserExistsChecker, ttl time.Duration, maxEntries int, now func() time.Time) *userCache {
	if now == nil {
		now = time.Now
	}
	return &userCache{
		check:      check,
		ttl:        ttl,
		maxEntries: maxEntries,
		now:        now,
		entries:    make(map[uuid.UUID]time.Time, maxEntries),
	}
}

func (c *userCache) size() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return len(c.entries)
}

func (c *userCache) exists(ctx context.Context, userID uuid.UUID) (bool, error) {
	t := c.now()
	c.mu.Lock()
	expires, hit := c.entries[userID]
	c.mu.Unlock()
	if hit && t.Before(expires) {
		return true, nil
	}

	ok, err := c.check(ctx, userID)
	if err != nil || !ok {
		return ok, err
	}

	c.mu.Lock()
	defer c.mu.Unlock()
	if len(c.entries) >= c.maxEntries {
		for k, exp := range c.entries {
			if !t.Before(exp) {
				delete(c.entries, k)
			}
		}
		if len(c.entries) >= c.maxEntries {
			clear(c.entries)
		}
	}
	c.entries[userID] = t.Add(c.ttl)
	return true, nil
}
