package httpx_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func TestWriteError_UnprocessableMapsTo422(t *testing.T) {
	req := httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/x", nil)
	rec := httptest.NewRecorder()
	httpx.WriteError(rec, req, errs.Unprocessable("SOME_CODE", "nope"))

	if rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("status = %d, want 422", rec.Code)
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body["code"] != "SOME_CODE" || body["message"] != "nope" {
		t.Fatalf("body = %v", body)
	}
}

func TestWriteError_OtherKinds(t *testing.T) {
	cases := []struct {
		err  error
		want int
	}{
		{errs.MethodNotAllowed("METHOD_NOT_ALLOWED", "no"), http.StatusMethodNotAllowed},
		{errs.Unavailable("MAINTENANCE_DISABLED", "off"), http.StatusServiceUnavailable},
		{errs.PaymentRequired("CREDITS_EXHAUSTED", "none left"), http.StatusPaymentRequired},
		{errs.BadGateway("AI_FAILED", "no answer"), http.StatusBadGateway},
	}
	for _, tc := range cases {
		req := httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/x", nil)
		req.Header.Set("x-vercel-id", "sin1::trace")
		rec := httptest.NewRecorder()
		httpx.WriteError(rec, req, tc.err)
		if rec.Code != tc.want {
			t.Fatalf("%v: status = %d, want %d", tc.err, rec.Code, tc.want)
		}
		var body map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if body["traceId"] != "sin1::trace" {
			t.Fatalf("%v: body = %v, want traceId", tc.err, body)
		}
	}
}
