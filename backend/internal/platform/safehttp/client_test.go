package safehttp

import (
	"context"
	"errors"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestIsBlockedIP(t *testing.T) {
	cases := map[string]bool{
		"127.0.0.1":              true,
		"10.1.2.3":               true,
		"172.16.0.1":             true,
		"192.168.1.1":            true,
		"169.254.169.254":        true,
		"100.100.100.200":        true,
		"0.0.0.0":                true,
		"::1":                    true,
		"fd00::1":                true,
		"::ffff:127.0.0.1":       true,
		"::ffff:169.254.169.254": true,
		"8.8.8.8":                false,
		"1.1.1.1":                false,
		"2606:4700::1111":        false,
	}
	for in, want := range cases {
		ip := net.ParseIP(in)
		if ip == nil {
			t.Fatalf("bad test ip %q", in)
		}
		if got := IsBlockedIP(ip); got != want {
			t.Errorf("IsBlockedIP(%s) = %v, want %v", in, got, want)
		}
	}
}

func get(c *http.Client, url string) (*http.Response, error) {
	req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	return c.Do(req)
}

func okServer() *httptest.Server {
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
}

func TestSafeClient_BlocksLoopbackAtDial(t *testing.T) {
	srv := okServer()
	defer srv.Close()

	c := NewClient(Options{Timeout: 5 * time.Second})
	resp, err := get(c, srv.URL)
	if err == nil {
		_ = resp.Body.Close()
	}
	if !errors.Is(err, ErrBlockedDestination) {
		t.Fatalf("err = %v, want ErrBlockedDestination", err)
	}
}

func TestSafeClient_AllowHostBypassesIPCheck(t *testing.T) {
	srv := okServer()
	defer srv.Close()

	c := NewClient(Options{Timeout: 5 * time.Second, AllowHosts: []string{"127.0.0.1"}})
	resp, err := get(c, srv.URL)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, want 200", resp.StatusCode)
	}
}

func TestSafeClient_DoesNotFollowRedirects(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "http://169.254.169.254/", http.StatusFound)
	}))
	defer srv.Close()

	c := NewClient(Options{Timeout: 5 * time.Second, AllowHosts: []string{"127.0.0.1"}})
	resp, err := get(c, srv.URL)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusFound {
		t.Fatalf("status = %d, want 302", resp.StatusCode)
	}
}
