package middleware

import (
	"context"
	"sync"
	"time"

	"github.com/google/uuid"
)

// CachedUserExists wraps check with a per-instance cache of positive answers.
// Only "exists" results are cached, for at most ttl; false and errors always
// hit the underlying check. The cache is a pure optimisation: a deleted user
// is rejected at the latest ttl after deletion, and an instance with a cold
// cache behaves exactly like the unwrapped checker.
func CachedUserExists(check UserExistsChecker, ttl time.Duration, maxEntries int, now func() time.Time) UserExistsChecker {
	if now == nil {
		now = time.Now
	}
	var (
		mu      sync.Mutex
		entries = make(map[uuid.UUID]time.Time, maxEntries)
	)
	return func(ctx context.Context, userID uuid.UUID) (bool, error) {
		t := now()
		mu.Lock()
		expires, hit := entries[userID]
		mu.Unlock()
		if hit && t.Before(expires) {
			return true, nil
		}

		ok, err := check(ctx, userID)
		if err != nil || !ok {
			return ok, err
		}

		mu.Lock()
		if len(entries) >= maxEntries {
			for k, exp := range entries {
				if !t.Before(exp) {
					delete(entries, k)
				}
			}
			if len(entries) >= maxEntries {
				clear(entries)
			}
		}
		entries[userID] = t.Add(ttl)
		mu.Unlock()
		return true, nil
	}
}
