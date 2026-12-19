// Package health serves the liveness and readiness probes.
package health

import (
	"context"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
)

const readyTimeout = 2 * time.Second

// Pinger is the dependency readiness is gated on (the database pool).
type Pinger interface {
	Ping(context.Context) error
}

// Routes returns GET /healthz (liveness, never touches the database) and
// GET /readyz (readiness, pings the database with a short timeout).
func Routes(p interface{ Ping(context.Context) error }) chi.Router {
	r := chi.NewRouter()
	r.Get("/healthz", Healthz)
	r.Get("/readyz", Readyz(p))
	return r
}

// Healthz reports that the process is up.
func Healthz(w http.ResponseWriter, _ *http.Request) {
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// Readyz reports whether the database answers within the readiness timeout.
func Readyz(p Pinger) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), readyTimeout)
		defer cancel()
		if err := p.Ping(ctx); err != nil {
			httpx.WriteJSON(w, http.StatusServiceUnavailable, map[string]string{"status": "unavailable"})
			return
		}
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	}
}
