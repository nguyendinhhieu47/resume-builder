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
