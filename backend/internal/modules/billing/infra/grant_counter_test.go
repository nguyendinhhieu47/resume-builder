package infra

import (
	"testing"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
)

// One network counts as one address: a home or a server gets a whole /64 of
// IPv6 and can pick any address in it.
func TestGrantCounter_WhatCountsAsOneAddress(t *testing.T) {
	at := time.Date(2026, 12, 25, 3, 0, 0, 0, time.UTC)
	for name, tc := range map[string]struct {
		first, second string
		same          bool
	}{
		"two addresses in one /64":  {"2001:db8:1:2::1", "2001:db8:1:2:ffff:ffff:ffff:ffff", true},
		"two /64s":                  {"2001:db8:1:2::1", "2001:db8:1:3::1", false},
		"IPv4 and the same mapped":  {"203.0.113.7", "::ffff:203.0.113.7", true},
		"two mapped IPv4 addresses": {"::ffff:203.0.113.7", "::ffff:203.0.113.8", false},
		"two IPv4 addresses":        {"203.0.113.7", "203.0.113.8", false},
		"no address":                {"", "unknown", true},
		"IPv6 and no address":       {"2001:db8::1", "", false},
	} {
		t.Run(name, func(t *testing.T) {
			c := NewGrantCounter(ratelimit.NewMemoryStore())
			for i, ip := range []string{tc.first, tc.second} {
				want := 1
				if i == 1 && tc.same {
					want = 2
				}
				if n, err := c.Add(t.Context(), ip, at); err != nil || n != want {
					t.Fatalf("Add(%q) = %d, %v; want %d", ip, n, err, want)
				}
			}
		})
	}
}

func TestGrantCounter_VietnamDay(t *testing.T) {
	c := NewGrantCounter(ratelimit.NewMemoryStore())
	midnight := time.Date(2026, 12, 25, 17, 0, 0, 0, time.UTC)
	for i, tc := range []struct {
		at   time.Time
		want int
	}{{midnight.Add(-24 * time.Hour), 1}, {midnight.Add(-time.Second), 2}, {midnight, 1}} {
		if n, err := c.Add(t.Context(), "203.0.113.7", tc.at); err != nil || n != tc.want {
			t.Fatalf("grant %d = %d, %v; want %d", i, n, err, tc.want)
		}
	}
}
