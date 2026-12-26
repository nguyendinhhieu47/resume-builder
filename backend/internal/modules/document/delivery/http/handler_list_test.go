package httpdelivery

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

// listRepo embeds the interface so only the list methods need implementing.
type listRepo struct {
	domain.DocumentRepository
	full    []domain.Document
	summary []domain.Document
}

func (r listRepo) ListByUser(context.Context, uuid.UUID, bool) ([]domain.Document, error) {
	return r.full, nil
}

func (r listRepo) ListSummariesByUser(context.Context, uuid.UUID, bool) ([]domain.Document, error) {
	return r.summary, nil
}

func TestList_SummaryViewOmitsContent(t *testing.T) {
	uid := uuid.New()
	id := uuid.New()
	repo := listRepo{
		full:    []domain.Document{{ID: id, UserID: uid, Title: "CV", Content: json.RawMessage(`{"a":1}`), DesignConfig: json.RawMessage(`{"b":2}`)}},
		summary: []domain.Document{{ID: id, UserID: uid, Title: "CV"}},
	}
	h := NewHandler(app.NewService(uow.Noop{}, repo, nil, nil, nil))

	call := func(url string) map[string]any {
		req := httptest.NewRequestWithContext(context.Background(), http.MethodGet, url, nil)
		req = req.WithContext(middleware.WithUserID(req.Context(), uid))
		rec := httptest.NewRecorder()
		h.List(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("status = %d, body %s", rec.Code, rec.Body)
		}
		var body struct {
			Items []map[string]any `json:"items"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || len(body.Items) != 1 {
			t.Fatalf("bad body %s (%v)", rec.Body, err)
		}
		return body.Items[0]
	}

	summary := call("/documents?view=summary")
	for _, key := range []string{"content", "designConfig"} {
		if _, ok := summary[key]; ok {
			t.Errorf("summary item must not contain %q", key)
		}
	}
	if summary["title"] != "CV" {
		t.Errorf("summary title = %v", summary["title"])
	}

	full := call("/documents")
	for _, key := range []string{"content", "designConfig"} {
		if _, ok := full[key]; !ok {
			t.Errorf("default list must keep %q", key)
		}
	}
}
