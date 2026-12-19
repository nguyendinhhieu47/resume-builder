package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
)

func TestTrustedRealIP_UsesSignedForwardedIPOverRewrittenRealIP(t *testing.T) {
	const key = "test-jwt-secret-0123456789abcdef"
	var seen string
	h := TrustedRealIP(true, key)(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		seen = ratelimit.ClientIP(r)
	}))

	req := httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/api/v1/auth/guest", nil)
	req.RemoteAddr = "143.13.116.14:443"
	req.Header.Set("X-Real-IP", "143.13.116.14") // Vercel's rewrite on the binding hop
	req.Header.Set(ratelimit.ForwardedClientIPHeader, "203.0.113.10")
	req.Header.Set(ratelimit.ForwardedClientIPSigHeader, ratelimit.SignClientIP(key, "203.0.113.10"))
	h.ServeHTTP(httptest.NewRecorder(), req)
	if seen != "203.0.113.10" {
		t.Fatalf("client IP = %s, want the signed forwarded 203.0.113.10", seen)
	}

	req.Header.Set(ratelimit.ForwardedClientIPSigHeader, ratelimit.SignClientIP("wrong-key", "203.0.113.10"))
	h.ServeHTTP(httptest.NewRecorder(), req)
	if seen != "143.13.116.14" {
		t.Fatalf("client IP with a forged signature = %s, want X-Real-IP 143.13.116.14", seen)
	}
}
