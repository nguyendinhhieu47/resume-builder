package health

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type fakePinger struct {
	err    error
	called bool
}

func (f *fakePinger) Ping(context.Context) error {
	f.called = true
	return f.err
}

func get(t *testing.T, p Pinger, path string) *httptest.ResponseRecorder {
	t.Helper()
	rec := httptest.NewRecorder()
	mux := http.NewServeMux()
	mux.HandleFunc("/healthz", Healthz)
	mux.HandleFunc("/readyz", Readyz(p))
	mux.ServeHTTP(rec, httptest.NewRequestWithContext(context.Background(), http.MethodGet, path, nil))
	return rec
}

func TestHealthz_NoDB(t *testing.T) {
	p := &fakePinger{err: errors.New("down")}
	rec := get(t, p, "/healthz")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if got := strings.TrimSpace(rec.Body.String()); got != `{"status":"ok"}` {
		t.Fatalf("body = %s", got)
	}
	if p.called {
		t.Fatal("healthz must not touch the database")
	}
}

func TestReadyz_OK(t *testing.T) {
	rec := get(t, &fakePinger{}, "/readyz")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if got := strings.TrimSpace(rec.Body.String()); got != `{"status":"ok"}` {
		t.Fatalf("body = %s", got)
	}
}

func TestReadyz_DBDown(t *testing.T) {
	rec := get(t, &fakePinger{err: errors.New("down")}, "/readyz")
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503", rec.Code)
	}
	if got := strings.TrimSpace(rec.Body.String()); got != `{"status":"unavailable"}` {
		t.Fatalf("body = %s", got)
	}
}
