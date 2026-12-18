package idempotency_test

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/idempotency"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
)

// memStore is an in-memory Store with the same claim semantics as the Postgres one.
type memStore struct {
	mu   sync.Mutex
	rows map[string]idempotency.Record
}

func newMemStore() *memStore { return &memStore{rows: map[string]idempotency.Record{}} }

func (s *memStore) id(u uuid.UUID, k string) string { return u.String() + "/" + k }

func (s *memStore) Claim(_ context.Context, u uuid.UUID, k string, hash []byte) (bool, idempotency.Record, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if rec, ok := s.rows[s.id(u, k)]; ok {
		return false, rec, nil
	}
	s.rows[s.id(u, k)] = idempotency.Record{RequestHash: hash}
	return true, idempotency.Record{}, nil
}

func (s *memStore) Complete(_ context.Context, u uuid.UUID, k string, rec idempotency.Record) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	cur := s.rows[s.id(u, k)]
	rec.RequestHash = cur.RequestHash
	s.rows[s.id(u, k)] = rec
	return nil
}

func (s *memStore) Release(_ context.Context, u uuid.UUID, k string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.rows, s.id(u, k))
	return nil
}

func (s *memStore) DeleteOlderThan(context.Context, time.Time) (int64, error) { return 0, nil }

func (s *memStore) size() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return len(s.rows)
}

var testUser = uuid.MustParse("11111111-1111-1111-1111-111111111111")

func serve(h http.Handler, key, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/documents", strings.NewReader(body))
	if key != "" {
		req.Header.Set("Idempotency-Key", key)
	}
	req = req.WithContext(middleware.WithUserID(req.Context(), testUser))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestIdempotency_ReplaysCompletedResponse(t *testing.T) {
	var calls atomic.Int32
	h := idempotency.Middleware(newMemStore())(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		n := calls.Add(1)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte(`{"n":` + string(rune('0'+n)) + `}`))
	}))

	first := serve(h, "k1", `{"a":1}`)
	second := serve(h, "k1", `{"a":1}`)

	if calls.Load() != 1 {
		t.Fatalf("handler calls = %d, want 1", calls.Load())
	}
	if second.Code != http.StatusCreated || second.Body.String() != first.Body.String() {
		t.Fatalf("replay = %d %q, want %d %q", second.Code, second.Body.String(), first.Code, first.Body.String())
	}
	if ct := second.Header().Get("Content-Type"); ct != "application/json" {
		t.Fatalf("replay content type = %q", ct)
	}
}

func TestIdempotency_DifferentBodySameKey422(t *testing.T) {
	h := idempotency.Middleware(newMemStore())(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusCreated)
	}))
	serve(h, "k1", `{"a":1}`)
	rec := serve(h, "k1", `{"a":2}`)
	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("status = %d, want 422", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), "IDEMPOTENCY_KEY_REUSED") {
		t.Fatalf("body = %s", rec.Body.String())
	}
}

func TestIdempotency_InProgress409(t *testing.T) {
	store := newMemStore()
	entered := make(chan struct{})
	release := make(chan struct{})
	h := idempotency.Middleware(store)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		close(entered)
		<-release
		w.WriteHeader(http.StatusCreated)
	}))

	done := make(chan struct{})
	go func() {
		serve(h, "k1", `{"a":1}`)
		close(done)
	}()
	<-entered
	rec := serve(h, "k1", `{"a":1}`)
	close(release)
	<-done

	if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "IDEMPOTENCY_IN_PROGRESS") {
		t.Fatalf("got %d %s, want 409 IDEMPOTENCY_IN_PROGRESS", rec.Code, rec.Body.String())
	}
}

func TestIdempotency_ServerErrorReleasesKey(t *testing.T) {
	store := newMemStore()
	var calls atomic.Int32
	h := idempotency.Middleware(store)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if calls.Add(1) == 1 {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusCreated)
	}))

	if rec := serve(h, "k1", `{}`); rec.Code != http.StatusInternalServerError {
		t.Fatalf("first = %d", rec.Code)
	}
	if store.size() != 0 {
		t.Fatalf("claim not released after 5xx")
	}
	if rec := serve(h, "k1", `{}`); rec.Code != http.StatusCreated {
		t.Fatalf("retry = %d, want 201 (handler re-run)", rec.Code)
	}
	if calls.Load() != 2 {
		t.Fatalf("handler calls = %d, want 2", calls.Load())
	}
}

func TestIdempotency_NoHeaderPassesThrough(t *testing.T) {
	store := newMemStore()
	var calls atomic.Int32
	h := idempotency.Middleware(store)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		calls.Add(1)
		w.WriteHeader(http.StatusCreated)
	}))
	serve(h, "", `{}`)
	serve(h, "", `{}`)
	if calls.Load() != 2 || store.size() != 0 {
		t.Fatalf("calls = %d rows = %d, want 2 and 0", calls.Load(), store.size())
	}
}

func TestIdempotency_KeyTooLong400(t *testing.T) {
	h := idempotency.Middleware(newMemStore())(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		t.Error("handler must not run")
	}))
	rec := serve(h, strings.Repeat("k", 256), `{}`)
	if rec.Code != http.StatusBadRequest || !strings.Contains(rec.Body.String(), "VALIDATION_FAILED") {
		t.Fatalf("got %d %s", rec.Code, rec.Body.String())
	}
}

func TestIdempotency_HandlerSeesBody(t *testing.T) {
	var got string
	h := idempotency.Middleware(newMemStore())(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		got = string(b)
		w.WriteHeader(http.StatusCreated)
	}))
	serve(h, "k1", `{"a":1}`)
	if got != `{"a":1}` {
		t.Fatalf("handler body = %q", got)
	}
}
