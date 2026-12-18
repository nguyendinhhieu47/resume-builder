// Package safehttp provides an outbound HTTP client that refuses to connect to
// internal network destinations (SSRF protection for user-supplied endpoints).
package safehttp

import (
	"context"
	"errors"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"syscall"
	"time"
)

// ErrBlockedDestination is returned when a connection targets a disallowed address.
var ErrBlockedDestination = errors.New("safehttp: destination address is not allowed")

// Options configures NewClient.
type Options struct {
	Timeout time.Duration
	// AllowHosts lists hostnames (as written in the request URL) that bypass the IP check,
	// e.g. an admin-configured private Ollama endpoint.
	AllowHosts []string
}

var blockedPrefixes = mustPrefixes(
	"0.0.0.0/8",
	"100.64.0.0/10",
	"192.0.0.0/24",
	"198.18.0.0/15",
)

func mustPrefixes(cidrs ...string) []netip.Prefix {
	out := make([]netip.Prefix, 0, len(cidrs))
	for _, c := range cidrs {
		out = append(out, netip.MustParsePrefix(c))
	}
	return out
}

// IsBlockedIP reports whether ip is loopback, private, link-local, unspecified, multicast,
// or in a reserved/shared range that must not be reachable from user-supplied URLs.
func IsBlockedIP(ip net.IP) bool {
	addr, ok := netip.AddrFromSlice(ip)
	if !ok {
		return true
	}
	addr = addr.Unmap()
	if addr.IsLoopback() || addr.IsPrivate() || addr.IsLinkLocalUnicast() ||
		addr.IsLinkLocalMulticast() || addr.IsUnspecified() || addr.IsMulticast() {
		return true
	}
	for _, p := range blockedPrefixes {
		if p.Contains(addr) {
			return true
		}
	}
	return false
}

// NewClient returns an http.Client that rejects blocked destinations at connect time
// (after DNS resolution, so DNS rebinding cannot bypass it) and never follows redirects.
func NewClient(opts Options) *http.Client {
	allow := make(map[string]struct{}, len(opts.AllowHosts))
	for _, h := range opts.AllowHosts {
		if h = strings.ToLower(strings.TrimSpace(h)); h != "" {
			allow[h] = struct{}{}
		}
	}

	guarded := &net.Dialer{
		Timeout: 10 * time.Second,
		Control: func(_, address string, _ syscall.RawConn) error {
			host, _, err := net.SplitHostPort(address)
			if err != nil {
				return ErrBlockedDestination
			}
			ip := net.ParseIP(host)
			if ip == nil || IsBlockedIP(ip) {
				return ErrBlockedDestination
			}
			return nil
		},
	}
	plain := &net.Dialer{Timeout: 10 * time.Second}

	transport := &http.Transport{
		Proxy: nil, // a proxy would hide the real destination from the dial check
		DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
			host, _, err := net.SplitHostPort(addr)
			if err == nil {
				if _, ok := allow[strings.ToLower(host)]; ok {
					return plain.DialContext(ctx, network, addr)
				}
			}
			return guarded.DialContext(ctx, network, addr)
		},
		TLSHandshakeTimeout: 10 * time.Second,
		MaxIdleConns:        10,
		IdleConnTimeout:     30 * time.Second,
	}

	return &http.Client{
		Timeout:   opts.Timeout,
		Transport: transport,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
}
