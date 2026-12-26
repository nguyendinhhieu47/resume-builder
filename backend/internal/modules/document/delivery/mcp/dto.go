package mcpdelivery

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/writingrules"
)

type DocumentSummaryDTO struct {
	ID         string `json:"id"`
	DocType    string `json:"docType"`
	Title      string `json:"title"`
	Slug       string `json:"slug"`
	TemplateID string `json:"templateId"`
	Status     string `json:"status"`
	AtsScore   *int   `json:"atsScore,omitempty"`
	UpdatedAt  string `json:"updatedAt"`
	Trashed    bool   `json:"trashed,omitempty"`
}

type DocumentDTO struct {
	ID             string         `json:"id"`
	DocType        string         `json:"docType"`
	LinkedResumeID *string        `json:"linkedResumeId,omitempty"`
	Title          string         `json:"title"`
	Slug           string         `json:"slug"`
	TemplateID     string         `json:"templateId"`
	Status         string         `json:"status"`
	AtsScore       *int           `json:"atsScore,omitempty"`
	DesignConfig   map[string]any `json:"designConfig"`
	Content        map[string]any `json:"content"`
	IsPublic       bool           `json:"isPublic"`
	CreatedAt      string         `json:"createdAt"`
	UpdatedAt      string         `json:"updatedAt"`
	// WritingWarnings is set only by create_document for resumes.
	WritingWarnings []writingrules.Finding `json:"writingWarnings,omitempty"`
}

type VersionSummaryDTO struct {
	ID         string  `json:"id"`
	DocumentID string  `json:"documentId"`
	Label      *string `json:"label,omitempty"`
	TemplateID string  `json:"templateId"`
	CreatedAt  string  `json:"createdAt"`
}

type VersionDTO struct {
	VersionSummaryDTO
	DesignConfig map[string]any `json:"designConfig"`
	Content      map[string]any `json:"content"`
}

func toVersionSummaryDTO(v domain.DocumentVersion) VersionSummaryDTO {
	return VersionSummaryDTO{
		ID:         v.ID.String(),
		DocumentID: v.DocumentID.String(),
		Label:      v.Label,
		TemplateID: v.TemplateID,
		CreatedAt:  v.CreatedAt.UTC().Format(time.RFC3339Nano),
	}
}

func toDocumentDTO(d domain.Document) DocumentDTO {
	var linked *string
	if d.LinkedResumeID != nil {
		s := d.LinkedResumeID.String()
		linked = &s
	}
	return DocumentDTO{
		ID:             d.ID.String(),
		DocType:        string(d.DocType),
		LinkedResumeID: linked,
		Title:          d.Title,
		Slug:           d.Slug,
		TemplateID:     d.TemplateID,
		Status:         string(d.Status),
		AtsScore:       d.AtsScore,
		DesignConfig:   rawToMap(d.DesignConfig),
		Content:        rawToMap(d.Content),
		IsPublic:       d.IsPublic,
		CreatedAt:      d.CreatedAt.UTC().Format(time.RFC3339Nano),
		UpdatedAt:      d.UpdatedAt.UTC().Format(time.RFC3339Nano),
	}
}

func rawToMap(raw json.RawMessage) map[string]any {
	out := make(map[string]any)
	if len(raw) > 0 {
		_ = json.Unmarshal(raw, &out)
	}
	return out
}

func uuidPtrStr(id *uuid.UUID) *string {
	if id == nil || *id == uuid.Nil {
		return nil
	}
	s := id.String()
	return &s
}
