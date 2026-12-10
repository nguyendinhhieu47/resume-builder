package ratelimit

import (
	"net/http/httptest"
	"testing"
	"time"
)

func TestLimiterWindowAndEviction(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	l := NewLimiter(2, time.Minute)
	l.nowFn = func() time.Time { return now }

	if !l.Allow("1.2.3.4") {
		t.Fatal("first request should be allowed")
	}
	if !l.Allow("1.2.3.4") {
		t.Fatal("second request should be allowed")
	}
	if l.Allow("1.2.3.4") {
		t.Fatal("third request in same window should be rejected")
	}
	if !l.Allow("5.6.7.8") {
		t.Fatal("separate key should have independent quota")
	}

	now = now.Add(61 * time.Second)
	if !l.Allow("1.2.3.4") {
		t.Fatal("request after window reset should be allowed")
	}
}

func TestClientIP(t *testing.T) {
	req := httptest.NewRequest("GET", "/", nil)
	req.RemoteAddr = "203.0.113.10:54321"
	if got := ClientIP(req); got != "203.0.113.10" {
		t.Fatalf("expected 203.0.113.10, got %s", got)
	}
}

func TestLimiterBoundedCapacityEviction(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	l := NewLimiter(5, time.Minute)
	l.maxBuckets = 3
	l.nowFn = func() time.Time { return now }

	_ = l.Allow("k1")
	now = now.Add(time.Second)
	_ = l.Allow("k2")
	now = now.Add(time.Second)
	_ = l.Allow("k3")
	now = now.Add(time.Second)
	_ = l.Allow("k4")

	if len(l.buckets) > 3 {
		t.Fatalf("expected bucket count capped at 3, got %d", len(l.buckets))
	}
	if _, ok := l.buckets["k1"]; ok {
		t.Fatal("expected oldest bucket k1 to be evicted when cap reached")
	}
}

func TestClientIPFromRequestTrustedProxyOnly(t *testing.T) {
	untrusted := httptest.NewRequest("GET", "/", nil)
	untrusted.RemoteAddr = "198.51.100.77:12345"
	untrusted.Header.Set("X-Forwarded-For", "203.0.113.9")
	untrusted.Header.Set("X-Real-IP", "203.0.113.9")
	if got := ClientIPFromRequest(untrusted); got != "198.51.100.77" {
		t.Fatalf("expected untrusted peer IP 198.51.100.77, got %s", got)
	}

	trusted := httptest.NewRequest("GET", "/", nil)
	trusted.RemoteAddr = "172.18.0.5:43210"
	trusted.Header.Set("X-Forwarded-For", "1.1.1.1, 203.0.113.44, 172.18.0.2")
	if got := ClientIPFromRequest(trusted); got != "203.0.113.44" {
		t.Fatalf("expected rightmost untrusted XFF 203.0.113.44, got %s", got)
	}
}
