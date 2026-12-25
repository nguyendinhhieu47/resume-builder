package httpx

import (
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"

	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const DefaultMaxBodyBytes int64 = 2 << 20 // 2 MiB

// TraceID identifies the request for support and log correlation: Vercel's x-vercel-id
// when the request came through the Vercel edge, else the chi request id.
func TraceID(r *http.Request) string {
	if id := r.Header.Get("x-vercel-id"); id != "" {
		return id
	}
	return chimw.GetReqID(r.Context())
}

// DecodeJSON enforces a max payload size and decodes JSON into dst.
func DecodeJSON(w http.ResponseWriter, r *http.Request, dst any) error {
	r.Body = http.MaxBytesReader(w, r.Body, DefaultMaxBodyBytes)
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(dst); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			return errs.Validation("PAYLOAD_TOO_LARGE", "Request body exceeds maximum allowed size (2MB)")
		}
		return errs.Validation("INVALID_JSON", "Invalid JSON request body")
	}
	return nil
}

// DecodeOptionalJSON decodes JSON when a body is present, ignoring io.EOF on empty bodies.
func DecodeOptionalJSON(w http.ResponseWriter, r *http.Request, dst any) error {
	if r.Body == nil {
		return nil
	}
	r.Body = http.MaxBytesReader(w, r.Body, DefaultMaxBodyBytes)
	if err := json.NewDecoder(r.Body).Decode(dst); err != nil {
		if errors.Is(err, io.EOF) {
			return nil
		}
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			return errs.Validation("PAYLOAD_TOO_LARGE", "Request body exceeds maximum allowed size (2MB)")
		}
		return errs.Validation("INVALID_JSON", "Invalid JSON request body")
	}
	return nil
}

// WriteJSON serializes payload with the given HTTP status code.
func WriteJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

// WriteError maps domain/application errors to safe HTTP JSON responses without leaking internal SQL details.
func WriteError(w http.ResponseWriter, r *http.Request, err error) {
	traceID := TraceID(r)
	appErr, ok := errs.As(err)
	if !ok {
		slog.ErrorContext(r.Context(), "unhandled internal error",
			"traceId", traceID, "method", r.Method, "path", r.URL.Path, "err", err)
		WriteJSON(w, http.StatusInternalServerError, map[string]any{
			"code":    "INTERNAL_ERROR",
			"message": "An unexpected internal error occurred",
			"traceId": traceID,
		})
		return
	}

	status := http.StatusInternalServerError
	switch appErr.Kind {
	case errs.KindValidation:
		status = http.StatusBadRequest
	case errs.KindUnauthorized:
		status = http.StatusUnauthorized
	case errs.KindForbidden:
		status = http.StatusForbidden
	case errs.KindNotFound:
		status = http.StatusNotFound
	case errs.KindConflict:
		status = http.StatusConflict
	case errs.KindTooManyRequests:
		status = http.StatusTooManyRequests
	case errs.KindUnprocessable:
		status = http.StatusUnprocessableEntity
	case errs.KindMethodNotAllowed:
		status = http.StatusMethodNotAllowed
	case errs.KindUnavailable:
		status = http.StatusServiceUnavailable
	case errs.KindPaymentRequired:
		status = http.StatusPaymentRequired
	case errs.KindBadGateway:
		status = http.StatusBadGateway
	case errs.KindInternal:
		status = http.StatusInternalServerError
		slog.ErrorContext(r.Context(), "application internal error",
			"traceId", traceID,
			"code", appErr.Code,
			"method", r.Method,
			"path", r.URL.Path,
			"err", appErr.Cause,
		)
	}

	resp := map[string]any{
		"code":    appErr.Code,
		"message": appErr.Message,
	}
	for k, v := range appErr.Meta {
		resp[k] = v
	}
	resp["traceId"] = traceID
	WriteJSON(w, status, resp)
}
