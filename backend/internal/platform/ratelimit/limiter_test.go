package ratelimit

import (
	"context"
	"net/http/httptest"
	"testing"
)

func TestClientIP(t *testing.T) {
	req := httptest.NewRequestWithContext(context.Background(), "GET", "/", nil)
	req.RemoteAddr = "203.0.113.10:54321"
	if got := ClientIP(req); got != "203.0.113.10" {
		t.Fatalf("expected 203.0.113.10, got %s", got)
	}
}

func TestClientIP_TrustedUsesXRealIP(t *testing.T) {
	req := httptest.NewRequestWithContext(context.Background(), "GET", "/", nil)
	req.RemoteAddr = "10.0.0.5:1234"
	req.Header.Set("X-Real-IP", "203.0.113.7")
	req.Header.Set("X-Forwarded-For", "1.1.1.1, 198.51.100.2")
	if got := ClientIPFromRequest(req, true); got != "203.0.113.7" {
		t.Fatalf("expected X-Real-IP 203.0.113.7, got %s", got)
	}

	req.Header.Set("X-Real-IP", "not-an-ip")
	if got := ClientIPFromRequest(req, true); got != "198.51.100.2" {
		t.Fatalf("expected right-most XFF 198.51.100.2, got %s", got)
	}

	req.Header.Del("X-Forwarded-For")
	if got := ClientIPFromRequest(req, true); got != "10.0.0.5" {
		t.Fatalf("expected RemoteAddr fallback 10.0.0.5, got %s", got)
	}
}

func TestClientIP_UntrustedIgnoresHeaders(t *testing.T) {
	req := httptest.NewRequestWithContext(context.Background(), "GET", "/", nil)
	req.RemoteAddr = "10.0.0.5:1234"
	req.Header.Set("X-Real-IP", "6.6.6.6")
	req.Header.Set("X-Forwarded-For", "6.6.6.6")
	if got := ClientIPFromRequest(req, false); got != "10.0.0.5" {
		t.Fatalf("expected 10.0.0.5, got %s", got)
	}
}

func TestClientIP_CountsAnIPv6NetworkOnce(t *testing.T) {
	key := func(remote string) string {
		req := httptest.NewRequestWithContext(context.Background(), "GET", "/", nil)
		req.RemoteAddr = remote
		return ClientIP(req)
	}
	if a, b := key("[2001:db8:1:2::1]:443"), key("[2001:db8:1:2:ffff::9]:443"); a != b || a != "2001:db8:1:2::/64" {
		t.Errorf("one network: %q and %q", a, b)
	}
	if key("[2001:db8:1:2::1]:443") == key("[2001:db8:1:3::1]:443") {
		t.Error("two networks share a key")
	}
	for remote, want := range map[string]string{"203.0.113.10:443": "203.0.113.10", "[::ffff:203.0.113.10]:443": "203.0.113.10", "": "unknown"} {
		if got := key(remote); got != want {
			t.Errorf("%q = %q, want %q", remote, got, want)
		}
	}
}
