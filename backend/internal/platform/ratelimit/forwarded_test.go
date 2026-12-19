package ratelimit

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

// Shared vectors with frontend/src/lib/auth/__tests__/security-helpers.test.ts:
// HMAC-SHA256(key, "ezcv-client-ip:v1:" + ip), hex.
const (
	testForwardKey = "test-jwt-secret-0123456789abcdef"
	sigIPv4        = "d1db2f747b3309e8f8716672682bb0abccf91ab3ead550373a12c5dab90da852"
	sigIPv6        = "7dc0a7b01f9c43d5aae80ffc09277523a46561268021f844b9359882abdb5430"
)

func forwardedRequest(ip, sig string) *http.Request {
	req := httptest.NewRequestWithContext(context.Background(), "GET", "/", nil)
	req.RemoteAddr = "143.13.116.14:443"
	req.Header.Set("X-Real-IP", "143.13.116.14")
	if ip != "" {
		req.Header.Set(ForwardedClientIPHeader, ip)
	}
	if sig != "" {
		req.Header.Set(ForwardedClientIPSigHeader, sig)
	}
	return req
}

func TestSignClientIP_MatchesSharedVectors(t *testing.T) {
	if got := SignClientIP(testForwardKey, "203.0.113.10"); got != sigIPv4 {
		t.Errorf("SignClientIP(ipv4) = %s, want %s", got, sigIPv4)
	}
	if got := SignClientIP(testForwardKey, "2001:db8::1"); got != sigIPv6 {
		t.Errorf("SignClientIP(ipv6) = %s, want %s", got, sigIPv6)
	}
}

func TestForwardedClientIP_AcceptsValidSignature(t *testing.T) {
	if got, ok := ForwardedClientIP(forwardedRequest("203.0.113.10", sigIPv4), testForwardKey); !ok || got != "203.0.113.10" {
		t.Errorf("ipv4 = %q, %v; want 203.0.113.10, true", got, ok)
	}
	if got, ok := ForwardedClientIP(forwardedRequest("2001:db8::1", sigIPv6), testForwardKey); !ok || got != "2001:db8::1" {
		t.Errorf("ipv6 = %q, %v; want 2001:db8::1, true", got, ok)
	}
}

func TestForwardedClientIP_RejectsSpoofing(t *testing.T) {
	cases := map[string]*http.Request{
		"no headers":             forwardedRequest("", ""),
		"ip without signature":   forwardedRequest("203.0.113.10", ""),
		"signature of other ip":  forwardedRequest("198.51.100.7", sigIPv4),
		"garbage signature":      forwardedRequest("203.0.113.10", "not-hex"),
		"not an ip":              forwardedRequest("evil", SignClientIP(testForwardKey, "evil")),
		"list instead of one ip": forwardedRequest("203.0.113.10, 10.0.0.1", SignClientIP(testForwardKey, "203.0.113.10, 10.0.0.1")),
	}
	for name, req := range cases {
		if got, ok := ForwardedClientIP(req, testForwardKey); ok {
			t.Errorf("%s: accepted %q", name, got)
		}
	}
	if _, ok := ForwardedClientIP(forwardedRequest("203.0.113.10", sigIPv4), ""); ok {
		t.Error("empty key must never accept a forwarded IP")
	}
}

func TestClientIPFromRequestWithKey_PrefersSignedForwardedIP(t *testing.T) {
	req := forwardedRequest("203.0.113.10", sigIPv4)
	if got := ClientIPFromRequestWithKey(req, true, testForwardKey); got != "203.0.113.10" {
		t.Errorf("trusted + signed = %s, want 203.0.113.10", got)
	}
	if got := ClientIPFromRequestWithKey(req, false, testForwardKey); got != "143.13.116.14" {
		t.Errorf("untrusted must ignore all headers, got %s", got)
	}
	bad := forwardedRequest("203.0.113.10", "00")
	if got := ClientIPFromRequestWithKey(bad, true, testForwardKey); got != "143.13.116.14" {
		t.Errorf("bad signature must fall back to X-Real-IP, got %s", got)
	}
}
