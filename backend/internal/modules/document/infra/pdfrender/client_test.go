package pdfrender

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"
	docdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func TestDeriveInternalSecret(t *testing.T) {
	if got := DeriveInternalSecret("  explicit-token  ", "jwt"); got != "explicit-token" {
		t.Fatalf("expected explicit token, got %q", got)
	}
	got1 := DeriveInternalSecret("", "test-jwt-secret-32-chars-minimum-01")
	got2 := DeriveInternalSecret("", "test-jwt-secret-32-chars-minimum-01")
	if len(got1) != 64 || got1 != got2 {
		t.Fatalf("expected deterministic 64-char hex HMAC, got %q vs %q", got1, got2)
	}
	if empty := DeriveInternalSecret("", ""); empty != "" {
		t.Fatalf("expected empty token when both secrets missing, got %q", empty)
	}
}

func TestRenderPDFClient(t *testing.T) {
	expectedToken := DeriveInternalSecret("", "shared-secret-32-bytes-minimum-1")
	doc := docdomain.Document{
		ID:           uuid.New(),
		DocType:      docdomain.DocTypeResume,
		Title:        "Principal Engineer",
		Slug:         "principal-engineer",
		TemplateID:   "harvard-ats-clean",
		DesignConfig: json.RawMessage(`{"paperSize":"a4"}`),
		Content:      json.RawMessage(`{"personalInfo":{"fullName":"Alex"}}`),
	}

	t.Run("sends token and returns PDF bytes", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/api/internal/render-pdf" {
				t.Fatalf("unexpected path %s", r.URL.Path)
			}
			if got := r.Header.Get("X-Internal-Render-Token"); got != expectedToken {
				t.Fatalf("expected token %s, got %s", expectedToken, got)
			}
			w.Header().Set("Content-Type", "application/pdf")
			_, _ = w.Write([]byte("%PDF-1.7\n%stub\n%%EOF"))
		}))
		defer srv.Close()

		c := NewClient(srv.URL, expectedToken)
		pdf, err := c.RenderPDF(context.Background(), doc, "en")
		if err != nil {
			t.Fatalf("RenderPDF failed: %v", err)
		}
		if string(pdf[:5]) != "%PDF-" {
			t.Fatalf("expected %%PDF- header, got %q", string(pdf))
		}
	})

	t.Run("sends the Vercel protection bypass only when configured", func(t *testing.T) {
		var got []string
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			got = append(got, r.Header.Get("x-vercel-protection-bypass"))
			_, _ = w.Write([]byte("%PDF-1.7\n%stub\n%%EOF"))
		}))
		defer srv.Close()

		if _, err := NewClient(srv.URL, expectedToken).RenderPDF(context.Background(), doc, ""); err != nil {
			t.Fatalf("RenderPDF without bypass: %v", err)
		}
		if _, err := NewClient(srv.URL, expectedToken).WithProtectionBypass(" bypass-secret ").RenderPDF(context.Background(), doc, ""); err != nil {
			t.Fatalf("RenderPDF with bypass: %v", err)
		}
		if len(got) != 2 || got[0] != "" || got[1] != "bypass-secret" {
			t.Fatalf("x-vercel-protection-bypass headers = %q, want [\"\" \"bypass-secret\"]", got)
		}
	})

	t.Run("rejects non-200 status and non-PDF body", func(t *testing.T) {
		errSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusUnauthorized)
		}))
		defer errSrv.Close()

		if _, err := NewClient(errSrv.URL, expectedToken).RenderPDF(context.Background(), doc, ""); !errs.IsKind(err, errs.KindInternal) {
			t.Fatalf("expected KindInternal on 401, got %v", err)
		}

		badBodySrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte("<html>not a pdf</html>"))
		}))
		defer badBodySrv.Close()

		if _, err := NewClient(badBodySrv.URL, expectedToken).RenderPDF(context.Background(), doc, ""); !errs.IsKind(err, errs.KindInternal) {
			t.Fatalf("expected KindInternal on non-PDF response, got %v", err)
		}
	})
}
