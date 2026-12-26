// Package handler is a Vercel Go function entrypoint, which the deployment does
// not use: Vercel runs `ezcv api` (see AGENTS.md §7). It serves the same router,
// built by app.New once per function instance.
package handler

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"sync"
	"sync/atomic"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/config"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/wiring/app"
)

// initTimeout bounds one cold-start attempt (config, DB connect, optional
// migrations); the default connect retries need about 9.75s at worst
// (3 pings of up to 3s plus 250ms and 500ms back-off).
const initTimeout = 20 * time.Second

var (
	logger = slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	// build creates the API handler; tests replace it.
	build = buildApp
	state lazyApp
)

// Handler is the function Vercel invokes for every request.
func Handler(w http.ResponseWriter, r *http.Request) {
	h, err := state.get()
	if err != nil {
		httpx.WriteJSON(w, http.StatusServiceUnavailable, map[string]any{
			"code":    "UNAVAILABLE",
			"message": "Service is starting or misconfigured",
			"traceId": httpx.TraceID(r),
		})
		return
	}
	h.ServeHTTP(w, r)
}

func buildApp(ctx context.Context) (http.Handler, error) {
	slog.SetDefault(logger)
	cfg, err := config.Load()
	if err != nil {
		return nil, err
	}
	// The pool lives as long as the instance, so the close func is not kept.
	h, _, err := app.New(ctx, cfg, logger)
	return h, err
}

// lazyApp builds the handler on first use and keeps it for the life of the
// instance. Unlike sync.Once it does not cache a failure: the next request
// after a failed attempt tries again. Requests that queued behind a failing
// attempt share its error instead of each starting a new one.
type lazyApp struct {
	ready    atomic.Bool
	failures atomic.Uint64
	mu       sync.Mutex
	handler  http.Handler // written under mu before ready is set
	lastErr  error        // guarded by mu
}

func (l *lazyApp) get() (http.Handler, error) {
	if l.ready.Load() {
		return l.handler, nil
	}
	seen := l.failures.Load()
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.ready.Load() {
		return l.handler, nil
	}
	if l.failures.Load() != seen {
		return nil, l.lastErr
	}

	ctx, cancel := context.WithTimeout(context.Background(), initTimeout)
	defer cancel()
	h, err := build(ctx)
	if err != nil {
		l.lastErr = err
		l.failures.Add(1)
		logger.Error("ezcv api initialisation failed", "err", err)
		return nil, err
	}
	l.handler = h
	l.ready.Store(true)
	return h, nil
}
