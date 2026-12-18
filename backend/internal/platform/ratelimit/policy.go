package ratelimit

import (
	"context"
	"log/slog"
	"time"
)

// Policy is a named fixed-window limit. The name prefixes every key so
// policies sharing one Store never collide.
type Policy struct {
	Name   string
	Limit  int
	Window time.Duration

	nowFn func() time.Time // tests only; nil means time.Now
}

// Allow records one hit for key under the policy and reports whether it is
// within the limit. A nil store or a non-positive limit disables the policy.
// A store failure fails open: availability wins over strictness, and the
// Vercel Firewall rules are the outer guard.
func (p Policy) Allow(ctx context.Context, s Store, key string) (bool, error) {
	if s == nil || p.Limit <= 0 || p.Window <= 0 {
		return true, nil
	}
	if key == "" {
		key = "unknown"
	}
	now := time.Now()
	if p.nowFn != nil {
		now = p.nowFn()
	}
	count, err := s.Hit(ctx, p.Name+":"+key, p.Window, now)
	if err != nil {
		slog.WarnContext(ctx, "rate limit store failed; allowing request",
			"policy", p.Name, "error", err)
		return true, err
	}
	return count <= p.Limit, nil
}

// Permit is Allow without the error: store failures are already logged and
// fail open, so request handlers only need the verdict.
func (p Policy) Permit(ctx context.Context, s Store, key string) bool {
	ok, _ := p.Allow(ctx, s, key)
	return ok
}
