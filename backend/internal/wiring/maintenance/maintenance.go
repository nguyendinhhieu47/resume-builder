// Package maintenance runs the periodic data-retention jobs that used to live in
// an in-process goroutine. It is invoked by a scheduler through Handler, so it
// works when instances scale to zero.
package maintenance

import (
	"context"
	"errors"
	"fmt"
	"time"
)

const (
	guestInactivity = 90 * 24 * time.Hour
	windowRetention = 24 * time.Hour
)

// Deps are the stores the maintenance run cleans. A nil dependency is skipped.
type Deps struct {
	Guests interface {
		CleanupInactiveGuests(context.Context, time.Duration) (int64, error)
	}
	RefreshTokens interface {
		DeleteExpired(context.Context, time.Time) (int64, error)
	}
	Idempotency interface {
		DeleteOlderThan(context.Context, time.Time) (int64, error)
	}
	RateLimits interface {
		DeleteBefore(context.Context, time.Time) (int64, error)
	}
	EmailChallenges interface {
		DeleteExpired(context.Context, time.Time) (int64, error)
	}
}

// Report holds how many rows each step deleted.
type Report struct {
	GuestsDeleted           int64 `json:"guestsDeleted"`
	RefreshTokensDeleted    int64 `json:"refreshTokensDeleted"`
	IdempotencyKeysDeleted  int64 `json:"idempotencyKeysDeleted"`
	RateLimitWindowsDeleted int64 `json:"rateLimitWindowsDeleted"`
	EmailChallengesDeleted  int64 `json:"emailChallengesDeleted"`
}

// Run executes every cleanup step. A failing step does not stop the others;
// the errors are joined. Nil dependencies are skipped and report 0.
func Run(ctx context.Context, d Deps, now time.Time) (Report, error) {
	var rep Report
	var errList []error

	step := func(name string, out *int64, fn func() (int64, error)) {
		n, err := fn()
		if err != nil {
			errList = append(errList, fmt.Errorf("%s: %w", name, err))
			return
		}
		*out = n
	}

	if d.Guests != nil {
		step("guests", &rep.GuestsDeleted, func() (int64, error) {
			return d.Guests.CleanupInactiveGuests(ctx, guestInactivity)
		})
	}
	if d.RefreshTokens != nil {
		step("refresh tokens", &rep.RefreshTokensDeleted, func() (int64, error) {
			return d.RefreshTokens.DeleteExpired(ctx, now)
		})
	}
	if d.Idempotency != nil {
		step("idempotency keys", &rep.IdempotencyKeysDeleted, func() (int64, error) {
			return d.Idempotency.DeleteOlderThan(ctx, now.Add(-windowRetention))
		})
	}
	if d.RateLimits != nil {
		step("rate limits", &rep.RateLimitWindowsDeleted, func() (int64, error) {
			return d.RateLimits.DeleteBefore(ctx, now.Add(-windowRetention))
		})
	}
	if d.EmailChallenges != nil {
		// Kept a day past expiry, so a late attempt is still told why it failed.
		step("email challenges", &rep.EmailChallengesDeleted, func() (int64, error) {
			return d.EmailChallenges.DeleteExpired(ctx, now.Add(-windowRetention))
		})
	}

	return rep, errors.Join(errList...)
}
