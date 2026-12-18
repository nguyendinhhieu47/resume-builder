package httpx

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func decodeBody(t *testing.T, rec *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode body %q: %v", rec.Body.String(), err)
	}
	return body
}

// serve runs WriteError behind chi's RequestID middleware, as the API router does.
func serve(req *http.Request, err error) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	chimw.RequestID(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		WriteError(w, r, err)
	})).ServeHTTP(rec, req)
	return rec
}

func TestWriteError_IncludesTraceID(t *testing.T) {
	prev := slog.Default()
	slog.SetDefault(slog.New(slog.DiscardHandler))
	t.Cleanup(func() { slog.SetDefault(prev) })

	cases := []struct {
		name string
		err  error
	}{
		{"app error", errs.NotFound("DOC_NOT_FOUND", "Document not found")},
		{"internal app error", errs.Internal("DB_FAILED", "Something failed", errors.New("boom"))},
		{"unknown error", errors.New("raw failure")},
	}
	for _, tc := range cases {
		t.Run(tc.name+" with x-vercel-id", func(t *testing.T) {
			req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/x", nil)
			req.Header.Set("x-vercel-id", "fra1::abc-123")
			body := decodeBody(t, serve(req, tc.err))
			if body["traceId"] != "fra1::abc-123" {
				t.Fatalf("traceId = %v, want x-vercel-id value", body["traceId"])
			}
			if body["code"] == nil || body["message"] == nil {
				t.Fatalf("body lost code/message: %v", body)
			}
		})
		t.Run(tc.name+" without x-vercel-id", func(t *testing.T) {
			req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/x", nil)
			var reqID string
			rec := httptest.NewRecorder()
			chimw.RequestID(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				reqID = chimw.GetReqID(r.Context())
				WriteError(w, r, tc.err)
			})).ServeHTTP(rec, req)
			body := decodeBody(t, rec)
			if reqID == "" || body["traceId"] != reqID {
				t.Fatalf("traceId = %v, want chi request id %q", body["traceId"], reqID)
			}
		})
	}
}

func TestTraceID(t *testing.T) {
	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/x", nil)
	if got := TraceID(req); got != "" {
		t.Fatalf("TraceID without ids = %q, want empty", got)
	}
	req.Header.Set("X-Vercel-Id", "iad1::xyz")
	if got := TraceID(req); got != "iad1::xyz" {
		t.Fatalf("TraceID = %q, want x-vercel-id", got)
	}
}
