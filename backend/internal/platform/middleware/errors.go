package middleware

import (
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"runtime/debug"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// NotFound answers unknown routes with the standard error body
// ({code, message, traceId}) instead of chi's plain-text 404.
func NotFound(w http.ResponseWriter, r *http.Request) {
	httpx.WriteError(w, r, errs.NotFound("NOT_FOUND", "Route not found"))
}

// MethodNotAllowed answers a known route called with an unsupported method
// with the standard error body instead of chi's empty 405.
func MethodNotAllowed(w http.ResponseWriter, r *http.Request) {
	httpx.WriteError(w, r, errs.MethodNotAllowed("METHOD_NOT_ALLOWED", "Method not allowed for this route"))
}

// Recoverer turns a panic into a 500 with the standard error body; the panic
// value and stack are logged once through httpx.WriteError. Like chi's
// Recoverer it re-panics http.ErrAbortHandler, which aborts the response on
// purpose, and writes no body on upgraded connections.
func Recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			rvr := recover()
			if rvr == nil {
				return
			}
			if err, ok := rvr.(error); ok && errors.Is(err, http.ErrAbortHandler) {
				panic(rvr)
			}
			cause := fmt.Errorf("panic: %v\n%s", rvr, debug.Stack())
			if r.Header.Get("Connection") == "Upgrade" {
				slog.ErrorContext(r.Context(), "panic recovered", "traceId", httpx.TraceID(r), "err", cause)
				return
			}
			httpx.WriteError(w, r, errs.Internal("INTERNAL_ERROR", "An unexpected internal error occurred", cause))
		}()
		next.ServeHTTP(w, r)
	})
}
