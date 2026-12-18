package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// stubBuilder swaps the package's app builder and logger for the test and
// resets the cached app afterwards.
func stubBuilder(t *testing.T, b func(context.Context) (http.Handler, error)) *bytes.Buffer {
	t.Helper()
	var logs bytes.Buffer
	prevBuild, prevLogger := build, logger
	build = b
	logger = slog.New(slog.NewJSONHandler(&logs, nil))
	state = lazyApp{}
	t.Cleanup(func() {
		build, logger = prevBuild, prevLogger
		state = lazyApp{}
	})
	return &logs
}

func serve(t *testing.T) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/healthz", http.NoBody)
	req.Header.Set("x-vercel-id", "fra1::abc-123")
	rec := httptest.NewRecorder()
	Handler(rec, req)
	return rec
}

func TestHandler_InitFailureReturns503ThenRetries(t *testing.T) {
	calls := 0
	logs := stubBuilder(t, func(context.Context) (http.Handler, error) {
		calls++
		if calls == 1 {
			return nil, errors.New("postgres unreachable")
		}
		return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusOK)
		}), nil
	})

	rec := serve(t)
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("first request: status = %d, want 503", rec.Code)
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode 503 body: %v (%s)", err, rec.Body.String())
	}
	want := map[string]any{
		"code":    "UNAVAILABLE",
		"message": "Service is starting or misconfigured",
		"traceId": "fra1::abc-123",
	}
	for k, v := range want {
		if body[k] != v {
			t.Errorf("503 body[%q] = %v, want %v", k, body[k], v)
		}
	}
	if len(body) != len(want) {
		t.Errorf("503 body = %v, want exactly %v", body, want)
	}
	if got := strings.Count(logs.String(), "postgres unreachable"); got != 1 {
		t.Errorf("init error logged %d times, want 1; logs:\n%s", got, logs.String())
	}

	if rec := serve(t); rec.Code != http.StatusOK {
		t.Fatalf("second request: status = %d, want 200 after a successful retry", rec.Code)
	}
	if rec := serve(t); rec.Code != http.StatusOK {
		t.Fatalf("third request: status = %d, want 200", rec.Code)
	}
	if calls != 2 {
		t.Errorf("builder called %d times, want 2 (a built app is reused)", calls)
	}
}

func TestHandler_QueuedRequestsShareAFailingAttempt(t *testing.T) {
	entered := make(chan struct{})
	release := make(chan struct{})
	var calls atomic.Int32
	stubBuilder(t, func(context.Context) (http.Handler, error) {
		if calls.Add(1) == 1 {
			close(entered)
			<-release
		}
		return nil, errors.New("postgres unreachable")
	})

	const waiters = 5
	codes := make(chan int, waiters+1)
	var wg sync.WaitGroup
	wg.Go(func() { codes <- serve(t).Code })
	<-entered
	for range waiters {
		wg.Go(func() { codes <- serve(t).Code })
	}
	// Give the waiters time to queue behind the running attempt.
	time.Sleep(100 * time.Millisecond)
	close(release)
	wg.Wait()
	close(codes)

	for code := range codes {
		if code != http.StatusServiceUnavailable {
			t.Errorf("status = %d, want 503", code)
		}
	}
	if got := calls.Load(); got != 1 {
		t.Errorf("builder called %d times, want 1: queued requests must not start their own attempt", got)
	}
}
