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
