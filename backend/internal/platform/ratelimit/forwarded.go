package ratelimit

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"net"
	"net/http"
	"strings"
)

// Headers the Next.js frontend sets on its server-side calls to the API. On Vercel the
// frontend reaches the backend through a service binding, and the platform rewrites
// X-Real-IP / X-Forwarded-For on that hop to the frontend's own egress address, so the
// real client IP travels in ForwardedClientIPHeader instead, signed so that a caller of
// the public /api/v1 routes cannot pick its own rate-limit key.
const (
	ForwardedClientIPHeader    = "X-EzCV-Client-IP"
	ForwardedClientIPSigHeader = "X-EzCV-Client-IP-Sig"
	forwardedClientIPContext   = "ezcv-client-ip:v1:"
)

// SignClientIP returns hex(HMAC-SHA256(key, "ezcv-client-ip:v1:" + ip)). The frontend
// computes the same value with JWT_SECRET (see frontend/src/lib/auth/security-helpers.ts).
func SignClientIP(key, ip string) string {
	mac := hmac.New(sha256.New, []byte(key))
	_, _ = mac.Write([]byte(forwardedClientIPContext + ip))
	return hex.EncodeToString(mac.Sum(nil))
}

// ForwardedClientIP returns the IP in ForwardedClientIPHeader when it is a single valid
// IP and ForwardedClientIPSigHeader is its signature under key. An empty key never
// accepts a forwarded IP.
func ForwardedClientIP(r *http.Request, key string) (string, bool) {
	if key == "" {
		return "", false
	}
	raw := strings.TrimSpace(r.Header.Get(ForwardedClientIPHeader))
	ip := net.ParseIP(raw)
	if ip == nil {
		return "", false
	}
	got, err := hex.DecodeString(strings.TrimSpace(r.Header.Get(ForwardedClientIPSigHeader)))
	if err != nil {
		return "", false
	}
	want, _ := hex.DecodeString(SignClientIP(key, raw))
	if !hmac.Equal(got, want) {
		return "", false
	}
	return ip.String(), true
}

// ClientIPFromRequestWithKey is ClientIPFromRequest preceded, when trustProxyHeaders is
// true, by a correctly signed forwarded client IP from the frontend.
func ClientIPFromRequestWithKey(r *http.Request, trustProxyHeaders bool, forwardKey string) string {
	if trustProxyHeaders {
		if ip, ok := ForwardedClientIP(r, forwardKey); ok {
			return ip
		}
	}
	return ClientIPFromRequest(r, trustProxyHeaders)
}
