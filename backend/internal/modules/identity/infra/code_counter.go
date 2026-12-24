package infra

import (
	"context"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// codeCounterKey is the one counter of the whole service.
const codeCounterKey = "email_code_day:service"

// windowCounters is the part of the rate limit store the counter needs.
type windowCounters interface {
	Hit(ctx context.Context, key string, window time.Duration, now time.Time) (int, error)
	Count(ctx context.Context, key string, window time.Duration, now time.Time) (int, error)
}

// CodeCounter keeps the daily count of code emails with the rate limit counters.
type CodeCounter struct{ counters windowCounters }

var _ domain.CodeCounter = (*CodeCounter)(nil)

func NewCodeCounter(counters windowCounters) *CodeCounter {
	return &CodeCounter{counters: counters}
}

func (c *CodeCounter) Add(ctx context.Context, day time.Time) (int, error) {
	n, err := c.counters.Hit(ctx, codeCounterKey, 24*time.Hour, day)
	if err != nil {
		return 0, errs.Internal("DB_COUNT_CODES", "Failed to count the email", err)
	}
	return n, nil
}

func (c *CodeCounter) Total(ctx context.Context, day time.Time) (int, error) {
	n, err := c.counters.Count(ctx, codeCounterKey, 24*time.Hour, day)
	if err != nil {
		return 0, errs.Internal("DB_COUNT_CODES", "Failed to count the emails", err)
	}
	return n, nil
}
