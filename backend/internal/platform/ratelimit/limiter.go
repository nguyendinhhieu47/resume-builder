package ratelimit

import (
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

type bucket struct {
	count   int
	resetAt time.Time
}

const defaultMaxBuckets = 10_000

// Limiter is a thread-safe fixed-window rate limiter with stale-entry eviction.
type Limiter struct {
	mu         sync.Mutex
	limit      int
	window     time.Duration
	maxBuckets int
	buckets    map[string]bucket
	ops        int
	nowFn      func() time.Time
}

func NewLimiter(limit int, window time.Duration) *Limiter {
	if limit <= 0 {
		limit = 60
	}
	if window <= 0 {
		window = time.Minute
	}
	return &Limiter{
		limit:      limit,
		window:     window,
		maxBuckets: defaultMaxBuckets,
		buckets:    make(map[string]bucket),
		nowFn:      time.Now,
	}
}

// Allow reports whether key has remaining quota in the current window.
func (l *Limiter) Allow(key string) bool {
	if key == "" {
		key = "unknown"
	}
	now := l.nowFn()

	l.mu.Lock()
	defer l.mu.Unlock()

	l.ops++
	if l.ops%256 == 0 || (l.maxBuckets > 0 && len(l.buckets) >= l.maxBuckets) {
		for k, b := range l.buckets {
			if !now.Before(b.resetAt) {
				delete(l.buckets, k)
			}
		}
	}

	b, ok := l.buckets[key]
	if !ok || !now.Before(b.resetAt) {
		if !ok && l.maxBuckets > 0 && len(l.buckets) >= l.maxBuckets {
			l.evictOldestLocked()
		}
		l.buckets[key] = bucket{count: 1, resetAt: now.Add(l.window)}
		return true
	}
	if b.count >= l.limit {
		return false
	}
	b.count++
	l.buckets[key] = b
	return true
}

func (l *Limiter) evictOldestLocked() {
	var oldestKey string
	var oldestReset time.Time
	first := true
	for k, b := range l.buckets {
		if first || b.resetAt.Before(oldestReset) {
			oldestKey = k
			oldestReset = b.resetAt
			first = false
		}
	}
	if oldestKey != "" {
		delete(l.buckets, oldestKey)
	}
}

// IsTrustedProxyIP reports whether ip belongs to loopback, private (Docker/RFC1918), or link-local ranges.
func IsTrustedProxyIP(ip net.IP) bool {
	if ip == nil {
		return false
	}
	return ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast()
}

// ClientIP extracts the normalized client IP from r.RemoteAddr (populated by TrustedRealIP middleware).
func ClientIP(r *http.Request) string {
	return normalizeHostIP(r.RemoteAddr)
}

// ClientIPFromRequest resolves the client IP while honoring forwarding headers only from trusted proxies.
func ClientIPFromRequest(r *http.Request) string {
	peer := normalizeHostIP(r.RemoteAddr)
	if peer == "unknown" {
		return "unknown"
	}
	peerIP := net.ParseIP(peer)
	if !IsTrustedProxyIP(peerIP) {
		return peer
	}

	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		var fallback string
		for i := len(parts) - 1; i >= 0; i-- {
			candidate := normalizeHostIP(parts[i])
			ip := net.ParseIP(candidate)
			if ip == nil {
				continue
			}
			fallback = ip.String()
			if !IsTrustedProxyIP(ip) {
				return fallback
			}
		}
		if fallback != "" {
			return fallback
		}
	}

	if realIP := normalizeHostIP(r.Header.Get("X-Real-IP")); realIP != "unknown" {
		if ip := net.ParseIP(realIP); ip != nil {
			return ip.String()
		}
	}

	return peer
}

func normalizeHostIP(raw string) string {
	addr := strings.TrimSpace(raw)
	if addr == "" {
		return "unknown"
	}
	if host, _, err := net.SplitHostPort(addr); err == nil && host != "" {
		addr = host
	}
	addr = strings.Trim(addr, "[]")
	if ip := net.ParseIP(addr); ip != nil {
		return ip.String()
	}
	return addr
}
