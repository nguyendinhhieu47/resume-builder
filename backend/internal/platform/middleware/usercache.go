package middleware

import (
	"context"
	"sync"
	"time"

	"github.com/google/uuid"
)

type userCache struct {
	check      SessionChecker
	ttl        time.Duration
	maxEntries int
	now        func() time.Time

	mu      sync.Mutex
	entries map[uuid.UUID]cachedSession
}

type cachedSession struct {
	state   SessionState
	expires time.Time
}

// CachedSessions wraps check with a per-instance cache of positive answers.
// Only states of existing users are cached, for at most ttl; a missing user and
// errors always hit the underlying check. The cache is a pure optimisation: a
// deleted user, or a token older than a new cutoff, is rejected at the latest
// ttl after the change, and an instance with a cold cache behaves exactly like
// the unwrapped checker.
func CachedSessions(check SessionChecker, ttl time.Duration, maxEntries int, now func() time.Time) SessionChecker {
	return newUserCache(check, ttl, maxEntries, now).state
}

func newUserCache(check SessionChecker, ttl time.Duration, maxEntries int, now func() time.Time) *userCache {
	if now == nil {
		now = time.Now
	}
	return &userCache{
		check:      check,
		ttl:        ttl,
		maxEntries: maxEntries,
		now:        now,
		entries:    make(map[uuid.UUID]cachedSession, maxEntries),
	}
}

func (c *userCache) size() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return len(c.entries)
}

func (c *userCache) state(ctx context.Context, userID uuid.UUID) (SessionState, error) {
	t := c.now()
	c.mu.Lock()
	cached, hit := c.entries[userID]
	c.mu.Unlock()
	if hit && t.Before(cached.expires) {
		return cached.state, nil
	}

	state, err := c.check(ctx, userID)
	if err != nil || !state.Exists {
		return state, err
	}

	c.mu.Lock()
	defer c.mu.Unlock()
	if len(c.entries) >= c.maxEntries {
		for k, e := range c.entries {
			if !t.Before(e.expires) {
				delete(c.entries, k)
			}
		}
		if len(c.entries) >= c.maxEntries {
			clear(c.entries)
		}
	}
	c.entries[userID] = cachedSession{state: state, expires: t.Add(c.ttl)}
	return state, nil
}
