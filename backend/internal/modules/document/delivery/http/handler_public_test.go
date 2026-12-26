package httpdelivery

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

type publicRepo struct {
	domain.DocumentRepository
	doc domain.Document
}

func (r publicRepo) GetPublicBySlug(context.Context, string, string) (domain.Document, error) {
	return r.doc, nil
}

func (r publicRepo) IncrementViewCount(context.Context, uuid.UUID) error { return nil }

func TestGetPublic_AnswersOnlyWithWhatAVisitorSees(t *testing.T) {
	score := 41
	owner, linked := uuid.New(), uuid.New()
	h := NewHandler(app.NewService(uow.Noop{}, publicRepo{doc: domain.Document{
		ID: uuid.New(), UserID: owner, OwnerUsername: "an", DocType: domain.DocTypeResume, LinkedResumeID: &linked,
		Title: "CV", Slug: "cv", TemplateID: "harvard-ats-clean", AtsScore: &score, IsPublic: true,
		Content:      json.RawMessage(`{"personalInfo":{"fullName":"An"},"skills":[{"name":"Go"},{"name":"SECRET","hidden":true}]}`),
		DesignConfig: json.RawMessage(`{"fontSize":11}`),
		CreatedAt:    time.Now(), UpdatedAt: time.Now(),
	}}, nil, nil, nil))

	rec := httptest.NewRecorder()
	h.GetPublic(rec, httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/public/an/cv", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body)
	}
	raw := rec.Body.String()
	for _, private := range []string{"SECRET", owner.String(), linked.String()} {
		if strings.Contains(raw, private) {
			t.Errorf("%s is in the answer: %s", private, raw)
		}
	}
	var body map[string]any
	if err := json.Unmarshal([]byte(raw), &body); err != nil {
		t.Fatal(err)
	}
	for _, key := range []string{"userId", "atsScore", "linkedResumeId", "status", "downloadCount"} {
		if _, ok := body[key]; ok {
			t.Errorf("%s is nobody else's business", key)
		}
	}
	// What the public page reads (frontend/src/features/public-viewer).
	for _, key := range []string{"id", "docType", "ownerUsername", "title", "slug", "templateId", "designConfig", "content", "viewCount", "createdAt", "updatedAt"} {
		if _, ok := body[key]; !ok {
			t.Errorf("the page needs %s", key)
		}
	}
}
