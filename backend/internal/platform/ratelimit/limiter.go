package ratelimit

import (
	"context"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

// Store counts hits per key in fixed windows. Implementations must be safe for
// concurrent use; the Postgres store is shared by every serverless instance.
type Store interface {
	// Hit records one hit for key in the window containing now and returns the
	// number of hits in that window, including this one.
	Hit(ctx context.Context, key string, window time.Duration, now time.Time) (count int, err error)
}

type memEntry struct {
	windowStart time.Time
	window      time.Duration
	count       int
}

type memoryStore struct {
	mu      sync.Mutex
	entries map[string]memEntry
	ops     int
}

// NewMemoryStore returns an in-process Store for tests and local development.
// It is not shared across instances, so production wiring must use NewPGStore.
func NewMemoryStore() Store {
	return &memoryStore{entries: make(map[string]memEntry)}
}

func (m *memoryStore) Hit(_ context.Context, key string, window time.Duration, now time.Time) (int, error) {
	start := now.Truncate(window)

	m.mu.Lock()
	defer m.mu.Unlock()

	m.ops++
	if m.ops%256 == 0 {
		for k, e := range m.entries {
			if !now.Before(e.windowStart.Add(e.window)) {
				delete(m.entries, k)
			}
		}
	}

	e, ok := m.entries[key]
	if !ok || !e.windowStart.Equal(start) {
		e = memEntry{windowStart: start, window: window}
	}
	e.count++
	m.entries[key] = e
	return e.count, nil
}

// ClientIP extracts the normalized client IP from r.RemoteAddr (populated by TrustedRealIP middleware).
func ClientIP(r *http.Request) string {
	return normalizeHostIP(r.RemoteAddr)
}

// ClientIPFromRequest resolves the client IP. Forwarding headers are honored only when
// trustProxyHeaders is true (the deployment sits behind a proxy that sets them): X-Real-IP
// first, then the right-most valid X-Forwarded-For entry, then RemoteAddr.
func ClientIPFromRequest(r *http.Request, trustProxyHeaders bool) string {
	if trustProxyHeaders {
		if v := strings.TrimSpace(r.Header.Get("X-Real-IP")); v != "" {
			if ip := net.ParseIP(normalizeHostIP(v)); ip != nil {
				return ip.String()
			}
		}
		parts := strings.Split(r.Header.Get("X-Forwarded-For"), ",")
		for i := len(parts) - 1; i >= 0; i-- {
			if ip := net.ParseIP(normalizeHostIP(parts[i])); ip != nil {
				return ip.String()
			}
		}
	}
	return normalizeHostIP(r.RemoteAddr)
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
