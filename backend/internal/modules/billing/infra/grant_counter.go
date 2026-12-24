package infra

import (
	"context"
	"net/netip"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// windowCounter is the part of the rate limit store the counter needs.
type windowCounter interface {
	Hit(ctx context.Context, key string, window time.Duration, now time.Time) (int, error)
}

// GrantCounter keeps the grants per IP address with the rate limit counters.
type GrantCounter struct{ counter windowCounter }

var _ domain.GrantCounter = (*GrantCounter)(nil)

func NewGrantCounter(counter windowCounter) *GrantCounter {
	return &GrantCounter{counter: counter}
}

func (c *GrantCounter) Add(ctx context.Context, ip string, at time.Time) (int, error) {
	// Windows are UTC days, so the Vietnam date picks the window. It starts 7
	// hours after the real day, which also keeps the cleanup from removing it early.
	n, err := c.counter.Hit(ctx, "trial_ip_day:"+network(ip), 24*time.Hour, domain.DateOf(at))
	if err != nil {
		return 0, errs.Internal("DB_COUNT_GRANTS", "Failed to change the credits", err)
	}
	return n, nil
}

// network is what counts as one address: an IPv4 address, or a whole /64 of
// IPv6, since one connection gets that many and can pick any of them.
func network(ip string) string {
	if ip == "" {
		return "unknown"
	}
	addr, err := netip.ParseAddr(ip)
	if err != nil {
		return ip
	}
	addr = addr.Unmap()
	if addr.Is4() {
		return addr.String()
	}
	return netip.PrefixFrom(addr.WithZone(""), 64).Masked().String()
}
