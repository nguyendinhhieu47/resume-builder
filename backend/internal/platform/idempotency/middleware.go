package idempotency

import (
	"bytes"
	"context"
	"crypto/sha256"
	"io"
	"log/slog"
	"net/http"

	"github.com/google/uuid"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const (
	// HeaderName is the request header that carries the client's key.
	HeaderName = "Idempotency-Key"
	// ReplayedHeader is set on responses served from a stored record.
	ReplayedHeader = "Idempotent-Replayed"

	maxKeyLength = 255
	maxBodyBytes = 2 << 20 // same cap as httpx.DecodeJSON
)

// Middleware makes a POST route idempotent for requests that send an
// Idempotency-Key header; requests without it pass through untouched.
// It must run after authentication (the key is scoped to the user).
func Middleware(store Store) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			key := r.Header.Get(HeaderName)
			if key == "" {
				next.ServeHTTP(w, r)
				return
			}
			userID, ok := middleware.UserIDFromContext(r.Context())
			if !ok {
				next.ServeHTTP(w, r)
				return
			}
			if len(key) > maxKeyLength {
				httpx.WriteError(w, r, errs.Validation("VALIDATION_FAILED", "Idempotency-Key must be at most 255 characters"))
				return
			}

			body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBodyBytes))
			if err != nil {
				httpx.WriteError(w, r, errs.Validation("VALIDATION_FAILED", "Request body is too large or unreadable"))
				return
			}
			r.Body = io.NopCloser(bytes.NewReader(body))
			hash := requestHash(r.Method, r.URL.Path, body)

			claimed, existing, err := store.Claim(r.Context(), userID, key, hash)
			if err != nil {
				httpx.WriteError(w, r, errs.Internal("INTERNAL_ERROR", "Could not process the request", err))
				return
			}
			if !claimed {
				replay(w, r, existing, hash)
				return
			}

			// Finish bookkeeping even if the client disconnected mid-request.
			bg := context.WithoutCancel(r.Context())
			finished := false
			defer func() {
				if finished {
					return
				}
				// Panic path: let the client retry, then re-panic via net/http.
				releaseClaim(bg, store, userID, key)
			}()

			rec := &recorder{ResponseWriter: w, status: http.StatusOK}
			next.ServeHTTP(rec, r)

			if rec.status >= http.StatusInternalServerError {
				releaseClaim(bg, store, userID, key)
				finished = true
				return
			}
			err = store.Complete(bg, userID, key, Record{
				RequestHash: hash,
				StatusCode:  rec.status,
				Body:        rec.body.Bytes(),
				ContentType: rec.Header().Get("Content-Type"),
			})
			if err != nil {
				// The response is already sent; drop the claim so a retry re-runs.
				slog.ErrorContext(r.Context(), "idempotency: store response failed", "err", err)
				releaseClaim(bg, store, userID, key)
			}
			finished = true
		})
	}
}

func replay(w http.ResponseWriter, r *http.Request, existing Record, hash []byte) {
	if !bytes.Equal(existing.RequestHash, hash) {
		httpx.WriteJSON(w, http.StatusUnprocessableEntity, map[string]any{
			"code":    "IDEMPOTENCY_KEY_REUSED",
			"message": "This Idempotency-Key was already used with a different request",
		})
		return
	}
	if existing.StatusCode == 0 {
		httpx.WriteError(w, r, errs.Conflict("IDEMPOTENCY_IN_PROGRESS", "A request with this Idempotency-Key is still being processed"))
		return
	}
	if existing.ContentType != "" {
		w.Header().Set("Content-Type", existing.ContentType)
	}
	w.Header().Set(ReplayedHeader, "true")
	w.WriteHeader(existing.StatusCode)
	_, _ = w.Write(existing.Body)
}

func releaseClaim(ctx context.Context, store Store, userID uuid.UUID, key string) {
	if err := store.Release(ctx, userID, key); err != nil {
		slog.ErrorContext(ctx, "idempotency: release claim failed", "err", err)
	}
}

func requestHash(method, path string, body []byte) []byte {
	h := sha256.New()
	h.Write([]byte(method))
	h.Write([]byte{0})
	h.Write([]byte(path))
	h.Write([]byte{0})
	h.Write(body)
	return h.Sum(nil)
}

// recorder passes the response through while keeping a copy to store. None of
// the guarded routes stream, so buffering a copy is fine.
type recorder struct {
	http.ResponseWriter
	status      int
	wroteHeader bool
	body        bytes.Buffer
}

func (r *recorder) WriteHeader(status int) {
	if !r.wroteHeader {
		r.status = status
		r.wroteHeader = true
	}
	r.ResponseWriter.WriteHeader(status)
}

func (r *recorder) Write(p []byte) (int, error) {
	if !r.wroteHeader {
		r.wroteHeader = true
	}
	r.body.Write(p)
	return r.ResponseWriter.Write(p)
}

// Unwrap lets http.ResponseController reach the underlying writer.
func (r *recorder) Unwrap() http.ResponseWriter { return r.ResponseWriter }
