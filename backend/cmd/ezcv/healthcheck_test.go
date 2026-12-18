package main

import (
	"context"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
)

func portOf(t *testing.T, srv *httptest.Server) string {
	t.Helper()
	_, port, err := net.SplitHostPort(srv.Listener.Addr().String())
	if err != nil {
		t.Fatalf("split host port: %v", err)
	}
	return port
}

func TestHealthcheck(t *testing.T) {
	tests := []struct {
		name   string
		status int
		want   int
	}{
		{"healthy", http.StatusOK, 0},
		{"degraded", http.StatusServiceUnavailable, 1},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			var gotPath string
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				gotPath = r.URL.Path
				w.WriteHeader(tc.status)
			}))
			defer srv.Close()

			if got := healthcheck(context.Background(), portOf(t, srv), srv.Client()); got != tc.want {
				t.Errorf("healthcheck = %d, want %d", got, tc.want)
			}
			if gotPath != "/api/v1/health" {
				t.Errorf("path = %q, want /api/v1/health", gotPath)
			}
		})
	}
}

func TestHealthcheck_Unreachable(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {}))
	port := portOf(t, srv)
	srv.Close()
	if got := healthcheck(context.Background(), port, http.DefaultClient); got != 1 {
		t.Errorf("healthcheck = %d, want 1", got)
	}
}

func TestRun_HealthcheckUsesPort(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()
	t.Setenv("APP_ENV", "development")
	t.Setenv("PORT", portOf(t, srv))

	var out, errb discard
	if code := run(context.Background(), []string{"healthcheck"}, &out, &errb); code != 0 {
		t.Errorf("code = %d, want 0", code)
	}
}

type discard struct{}

func (discard) Write(p []byte) (int, error) { return len(p), nil }
