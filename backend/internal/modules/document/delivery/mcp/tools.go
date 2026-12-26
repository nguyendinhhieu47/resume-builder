package mcpdelivery

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	agentcontract "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/contract"
	docapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/auth"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/templates"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/writingrules"
)

type PDFRenderer interface {
	RenderPDF(ctx context.Context, doc domain.Document, locale string) ([]byte, error)
}

type Dependencies struct {
	Docs        *docapp.Service
	Agents      agentcontract.AuditRecorder
	PDFRenderer PDFRenderer
}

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

func Register(s *mcp.Server, deps Dependencies) {
	registerPublicTools(s)
	registerReadTools(s, deps)
	registerWriteTools(s, deps)
	registerResources(s)
	registerPrompts(s)
}

func registerPublicTools(s *mcp.Server) {
	type schemaIn struct {
		DocType string `json:"docType,omitempty" jsonschema:"Document type: 'resume' (default) or 'cover_letter'"`
	}
	type schemaOut struct {
		DocType string         `json:"docType"`
		Schema  map[string]any `json:"schema"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_content_schema",
		Description: "Return the JSON Schema that resume or cover_letter content must conform to.",
		Annotations: &mcp.ToolAnnotations{ReadOnlyHint: true},
	}, func(_ context.Context, _ *mcp.CallToolRequest, in schemaIn) (*mcp.CallToolResult, schemaOut, error) {
		dt, err := domain.ParseDocType(in.DocType)
		if err != nil {
			return nil, schemaOut{}, err
		}
		var parsed map[string]any
		_ = json.Unmarshal([]byte(domain.RawContentSchema(dt)), &parsed)
		return nil, schemaOut{DocType: string(dt), Schema: parsed}, nil
	})

	type validateIn struct {
		DocType string         `json:"docType,omitempty" jsonschema:"Document type: 'resume' (default) or 'cover_letter'"`
		Content map[string]any `json:"content" jsonschema:"Candidate content JSON object to validate"`
	}
	type validateOut struct {
		Valid bool   `json:"valid"`
		Error string `json:"error,omitempty"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "validate_cv_content",
		Description: "Validate resume or cover letter content JSON against the EzCV Zod-exported schema without saving.",
		Annotations: &mcp.ToolAnnotations{ReadOnlyHint: true},
	}, func(_ context.Context, _ *mcp.CallToolRequest, in validateIn) (*mcp.CallToolResult, validateOut, error) {
		dt, err := domain.ParseDocType(in.DocType)
		if err != nil {
			return nil, validateOut{Valid: false, Error: err.Error()}, nil
		}
		raw, err := json.Marshal(in.Content)
		if err != nil {
			return nil, validateOut{Valid: false, Error: err.Error()}, nil
		}
		if err := domain.ValidateContent(dt, raw); err != nil {
			return nil, validateOut{Valid: false, Error: err.Error()}, nil
		}
		return nil, validateOut{Valid: true}, nil
	})

	type templatesIn struct{}
	type templatesOut struct {
		Templates []templates.Template `json:"templates"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "list_templates",
		Description: "List the CV templates of EzCV with their column count and whether applicant tracking systems read them well (atsSafe).",
		Annotations: &mcp.ToolAnnotations{ReadOnlyHint: true},
	}, func(_ context.Context, _ *mcp.CallToolRequest, _ templatesIn) (*mcp.CallToolResult, templatesOut, error) {
		return nil, templatesOut{Templates: templates.All()}, nil
	})
}

func registerReadTools(s *mcp.Server, deps Dependencies) {
	type listIn struct {
		IncludeTrashed bool `json:"includeTrashed,omitempty" jsonschema:"Also list the documents in the trash, marked trashed"`
	}
	type listOut struct {
		Items []DocumentSummaryDTO `json:"items"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "list_documents",
		Description: "List resumes and cover letters accessible to the current token.",
		Annotations: &mcp.ToolAnnotations{ReadOnlyHint: true},
	}, func(ctx context.Context, _ *mcp.CallToolRequest, in listIn) (*mcp.CallToolResult, listOut, error) {
		p, err := requireScope(ctx, agentcontract.ScopeDocsRead, nil)
		if err != nil {
			return nil, listOut{}, err
		}
		docs, err := deps.Docs.ListSummaries(ctx, p.UserID, false)
		if err != nil {
			return nil, listOut{}, err
		}
		if in.IncludeTrashed {
			trashed, err := deps.Docs.ListSummaries(ctx, p.UserID, true)
			if err != nil {
				return nil, listOut{}, err
			}
			docs = append(docs, trashed...)
		}
		items := make([]DocumentSummaryDTO, 0, len(docs))
		for _, d := range docs {
			if p.DocumentID != nil && d.ID != *p.DocumentID {
				continue
			}
			items = append(items, DocumentSummaryDTO{
				ID:         d.ID.String(),
				DocType:    string(d.DocType),
				Title:      d.Title,
				Slug:       d.Slug,
				TemplateID: d.TemplateID,
				Status:     string(d.Status),
				AtsScore:   d.AtsScore,
				UpdatedAt:  d.UpdatedAt.UTC().Format(time.RFC3339Nano),
				Trashed:    d.DeletedAt != nil,
			})
		}
		return nil, listOut{Items: items}, nil
	})

	type getIn struct {
		ID string `json:"id" jsonschema:"UUID of the document to fetch"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_document",
		Description: "Fetch full document metadata, designConfig, and structured content JSON by UUID.",
		Annotations: &mcp.ToolAnnotations{ReadOnlyHint: true},
	}, func(ctx context.Context, _ *mcp.CallToolRequest, in getIn) (*mcp.CallToolResult, DocumentDTO, error) {
		docID, err := uuid.Parse(strings.TrimSpace(in.ID))
		if err != nil || docID == uuid.Nil {
			return nil, DocumentDTO{}, errs.Validation("INVALID_ID", "id must be a valid UUID")
		}
		p, err := requireScope(ctx, agentcontract.ScopeDocsRead, &docID)
		if err != nil {
			return nil, DocumentDTO{}, err
		}
		doc, err := deps.Docs.Get(ctx, p.UserID, docID)
		if err != nil {
			return nil, DocumentDTO{}, err
		}
		return nil, toDocumentDTO(doc), nil
	})

	type versionsIn struct {
		DocumentID string `json:"documentId" jsonschema:"UUID of the document"`
	}
	type versionsOut struct {
		Items []VersionSummaryDTO `json:"items"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "list_versions",
		Description: "List saved version snapshots for a document, without their content; get_version returns one with it.",
		Annotations: &mcp.ToolAnnotations{ReadOnlyHint: true},
	}, func(ctx context.Context, _ *mcp.CallToolRequest, in versionsIn) (*mcp.CallToolResult, versionsOut, error) {
		docID, err := uuid.Parse(strings.TrimSpace(in.DocumentID))
		if err != nil || docID == uuid.Nil {
			return nil, versionsOut{}, errs.Validation("INVALID_ID", "documentId must be a valid UUID")
		}
		p, err := requireScope(ctx, agentcontract.ScopeDocsRead, &docID)
		if err != nil {
			return nil, versionsOut{}, err
		}
		vers, err := deps.Docs.ListVersions(ctx, p.UserID, docID)
		if err != nil {
			return nil, versionsOut{}, err
		}
		items := make([]VersionSummaryDTO, 0, len(vers))
		for _, v := range vers {
			items = append(items, toVersionSummaryDTO(v))
		}
		return nil, versionsOut{Items: items}, nil
	})

	type versionIn struct {
		DocumentID string `json:"documentId" jsonschema:"UUID of the document"`
		VersionID  string `json:"versionId" jsonschema:"UUID of the version, from list_versions"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "get_version",
		Description: "Fetch one saved version snapshot of a document with its content and designConfig.",
		Annotations: &mcp.ToolAnnotations{ReadOnlyHint: true},
	}, func(ctx context.Context, _ *mcp.CallToolRequest, in versionIn) (*mcp.CallToolResult, VersionDTO, error) {
		docID, err := uuid.Parse(strings.TrimSpace(in.DocumentID))
		if err != nil || docID == uuid.Nil {
			return nil, VersionDTO{}, errs.Validation("INVALID_ID", "documentId must be a valid UUID")
		}
		verID, err := uuid.Parse(strings.TrimSpace(in.VersionID))
		if err != nil || verID == uuid.Nil {
			return nil, VersionDTO{}, errs.Validation("INVALID_VERSION_ID", "versionId must be a valid UUID")
		}
		p, err := requireScope(ctx, agentcontract.ScopeDocsRead, &docID)
		if err != nil {
			return nil, VersionDTO{}, err
		}
		ver, err := deps.Docs.GetVersion(ctx, p.UserID, docID, verID)
		if err != nil {
			return nil, VersionDTO{}, err
		}
		return nil, VersionDTO{
			VersionSummaryDTO: toVersionSummaryDTO(ver),
			DesignConfig:      rawToMap(ver.DesignConfig),
			Content:           rawToMap(ver.Content),
		}, nil
	})

	type exportPdfIn struct {
		ID            string `json:"id" jsonschema:"UUID of the resume or cover letter to export to PDF"`
		Language      string `json:"language,omitempty" jsonschema:"Optional document locale override: en, vi, zh-CN, zh-TW, ja, or ko"`
		IncludeBase64 bool   `json:"includeBase64,omitempty" jsonschema:"Set true to also include base64-encoded PDF bytes in structured output"`
	}
	type exportPdfOut struct {
		DocumentID  string `json:"documentId"`
		DocType     string `json:"docType"`
		Title       string `json:"title"`
		TemplateID  string `json:"templateId"`
		Filename    string `json:"filename"`
		MimeType    string `json:"mimeType"`
		SizeBytes   int    `json:"sizeBytes"`
		SHA256      string `json:"sha256"`
		ResourceURI string `json:"resourceUri"`
		Base64      string `json:"base64,omitempty"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "export_document_pdf",
		Description: "Render a resume or cover letter to a formatted PDF using the active EzCV template engine and return both an embedded PDF resource and file metadata.",
		Annotations: &mcp.ToolAnnotations{ReadOnlyHint: true},
	}, func(ctx context.Context, req *mcp.CallToolRequest, in exportPdfIn) (*mcp.CallToolResult, exportPdfOut, error) {
		docID, err := uuid.Parse(strings.TrimSpace(in.ID))
		if err != nil || docID == uuid.Nil {
			return nil, exportPdfOut{}, errs.Validation("INVALID_ID", "id must be a valid UUID")
		}
		p, err := requireScope(ctx, agentcontract.ScopeDocsRead, &docID)
		if err != nil {
			return nil, exportPdfOut{}, err
		}
		if deps.PDFRenderer == nil {
			return nil, exportPdfOut{}, errs.Internal("PDF_RENDERER_UNAVAILABLE", "Server-side PDF renderer is not configured", nil)
		}
		doc, err := deps.Docs.Get(ctx, p.UserID, docID)
		if err != nil {
			return nil, exportPdfOut{}, err
		}
		pdfBytes, err := deps.PDFRenderer.RenderPDF(ctx, doc, strings.TrimSpace(in.Language))
		if err != nil {
			recordAudit(ctx, deps.Agents, p, req, "export_document_pdf", &doc.ID, nil, "error")
			return nil, exportPdfOut{}, err
		}

		sum := sha256.Sum256(pdfBytes)
		filename := buildSafeExportFilename(doc.Slug, doc.DocType)
		resourceURI := fmt.Sprintf("ezcv://documents/%s/%s", doc.ID.String(), filename)
		out := exportPdfOut{
			DocumentID:  doc.ID.String(),
			DocType:     string(doc.DocType),
			Title:       doc.Title,
			TemplateID:  doc.TemplateID,
			Filename:    filename,
			MimeType:    "application/pdf",
			SizeBytes:   len(pdfBytes),
			SHA256:      hex.EncodeToString(sum[:]),
			ResourceURI: resourceURI,
		}
		if in.IncludeBase64 {
			out.Base64 = base64.StdEncoding.EncodeToString(pdfBytes)
		}
		metaJSON, _ := json.Marshal(out)
		recordAudit(ctx, deps.Agents, p, req, "export_document_pdf", &doc.ID, nil, "ok")

		return &mcp.CallToolResult{
			Content: []mcp.Content{
				&mcp.TextContent{Text: string(metaJSON)},
				&mcp.EmbeddedResource{
					Resource: &mcp.ResourceContents{
						URI:      resourceURI,
						MIMEType: "application/pdf",
						Blob:     pdfBytes,
					},
				},
			},
		}, out, nil
	})
}

func buildSafeExportFilename(slug string, docType domain.DocType) string {
	var b strings.Builder
	prevDash := false
	for _, r := range strings.ToLower(strings.TrimSpace(slug)) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			prevDash = false
		} else if !prevDash && b.Len() > 0 {
			b.WriteByte('-')
			prevDash = true
		}
		if b.Len() >= 80 {
			break
		}
	}
	base := strings.Trim(b.String(), "-")
	if base == "" {
		if docType == domain.DocTypeCoverLetter {
			base = "cover-letter"
		} else {
			base = "resume"
		}
	}
	return base + ".pdf"
}

func registerWriteTools(s *mcp.Server, deps Dependencies) {
	type createIn struct {
		DocType        string         `json:"docType,omitempty" jsonschema:"'resume' (default) or 'cover_letter'"`
		Title          string         `json:"title" jsonschema:"Document title"`
		TemplateID     string         `json:"templateId,omitempty" jsonschema:"Template ID (defaults to harvard-ats-clean)"`
		LinkedResumeID string         `json:"linkedResumeId,omitempty" jsonschema:"Optional resume UUID when creating a cover letter"`
		DesignConfig   map[string]any `json:"designConfig,omitempty" jsonschema:"Optional visual design configuration"`
		Content        map[string]any `json:"content" jsonschema:"Structured resume or cover letter content JSON"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "create_document",
		Description: "Create a new resume or cover letter validated against the EzCV content schema. Text you write should follow get_writing_guidelines; the result lists writingWarnings for wording in text you changed (hints only, never blocking).",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in createIn) (*mcp.CallToolResult, DocumentDTO, error) {
		p, err := requireScope(ctx, agentcontract.ScopeDocsWrite, nil)
		if err != nil {
			return nil, DocumentDTO{}, err
		}
		if p.DocumentID != nil {
			return nil, DocumentDTO{}, errs.Forbidden("DOCUMENT_SCOPED_TOKEN", "This pairing token is scoped to a single document and cannot create new documents", nil)
		}
		dt, err := domain.ParseDocType(in.DocType)
		if err != nil {
			return nil, DocumentDTO{}, err
		}
		contentRaw, err := json.Marshal(in.Content)
		if err != nil {
			return nil, DocumentDTO{}, errs.Validation("INVALID_JSON", "Invalid content object")
		}
		if err := domain.ValidateContent(dt, contentRaw); err != nil {
			return nil, DocumentDTO{}, err
		}
		if err := templates.Check(in.TemplateID); err != nil {
			return nil, DocumentDTO{}, err
		}
		designRaw := json.RawMessage(`{}`)
		if len(in.DesignConfig) > 0 {
			designRaw, _ = json.Marshal(in.DesignConfig)
		}
		var linked *uuid.UUID
		if strings.TrimSpace(in.LinkedResumeID) != "" {
			id, parseErr := uuid.Parse(strings.TrimSpace(in.LinkedResumeID))
			if parseErr != nil {
				return nil, DocumentDTO{}, errs.Validation("INVALID_LINKED_RESUME_ID", "linkedResumeId must be a valid UUID")
			}
			linked = &id
		}
		created, err := deps.Docs.Create(ctx, domain.NewDocumentParams{
			UserID:         p.UserID,
			DocType:        string(dt),
			LinkedResumeID: linked,
			Title:          in.Title,
			TemplateID:     in.TemplateID,
			DesignConfig:   designRaw,
			Content:        contentRaw,
		}, p.IsAnonymous)
		if err != nil {
			recordAudit(ctx, deps.Agents, p, req, "create_document", nil, nil, "error")
			return nil, DocumentDTO{}, err
		}
		recordAudit(ctx, deps.Agents, p, req, "create_document", &created.ID, nil, "ok")
		out := toDocumentDTO(created)
		if dt == domain.DocTypeResume {
			out.WritingWarnings = writingrules.LintChanges(map[string]any{}, in.Content)
		}
		return nil, out, nil
	})

	type updateContentIn struct {
		DocumentID        string         `json:"documentId" jsonschema:"UUID of the document to update"`
		ExpectedUpdatedAt string         `json:"expectedUpdatedAt" jsonschema:"Required RFC3339 updatedAt timestamp from the latest get_document response (prevents overwriting user manual edits)"`
		Content           map[string]any `json:"content" jsonschema:"Complete validated content JSON object"`
		Title             *string        `json:"title,omitempty" jsonschema:"Optional updated title"`
	}
	type writeOut struct {
		Document        DocumentDTO            `json:"document"`
		VersionID       *string                `json:"versionId,omitempty"`
		WritingWarnings []writingrules.Finding `json:"writingWarnings,omitempty"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "update_document_content",
		Description: "Replace a document's complete content JSON. Always call get_document first and pass expectedUpdatedAt to avoid overwriting user manual edits; prefer patch_document_content for section-level edits. Automatically creates a pre-edit snapshot and emits a live workbench update. Text you write should follow get_writing_guidelines; the result lists writingWarnings for wording in text you changed (hints only, never blocking).",
		Annotations: &mcp.ToolAnnotations{IdempotentHint: true},
	}, func(ctx context.Context, req *mcp.CallToolRequest, in updateContentIn) (*mcp.CallToolResult, writeOut, error) {
		docID, err := uuid.Parse(strings.TrimSpace(in.DocumentID))
		if err != nil || docID == uuid.Nil {
			return nil, writeOut{}, errs.Validation("INVALID_ID", "documentId must be a valid UUID")
		}
		p, err := requireScope(ctx, agentcontract.ScopeDocsWrite, &docID)
		if err != nil {
			return nil, writeOut{}, err
		}
		existing, err := deps.Docs.Get(ctx, p.UserID, docID)
		if err != nil {
			return nil, writeOut{}, err
		}
		contentRaw, err := json.Marshal(in.Content)
		if err != nil {
			return nil, writeOut{}, errs.Validation("INVALID_JSON", "Invalid content object")
		}
		if strings.TrimSpace(in.ExpectedUpdatedAt) == "" {
			return nil, writeOut{}, errs.Validation(
				"EXPECTED_UPDATED_AT_REQUIRED",
				"expectedUpdatedAt is required to prevent overwriting manual edits. Call get_document first to read the latest content and updatedAt, merge your changes, then retry.",
			)
		}
		expectedTime, err := parseOptionalTime(&in.ExpectedUpdatedAt)
		if err != nil {
			return nil, writeOut{}, err
		}

		client := resolveClientName(p, req)
		snapLabel := fmt.Sprintf("Before MCP: %s – update_document_content", client)
		updated, snapID, err := deps.Docs.UpdateWithSnapshot(ctx, p.UserID, docID, docapp.UpdateCommand{
			Title:             in.Title,
			Content:           contentRaw,
			ValidateContent:   true,
			IsGuest:           p.IsAnonymous,
			ExpectedUpdatedAt: expectedTime,
			AutoSnapshotLabel: &snapLabel,
		})
		if err != nil {
			recordAudit(ctx, deps.Agents, p, req, "update_document_content", &docID, nil, "error")
			return nil, writeOut{}, err
		}
		recordAudit(ctx, deps.Agents, p, req, "update_document_content", &docID, snapID, "ok")
		return nil, writeOut{
			Document:        toDocumentDTO(updated),
			VersionID:       uuidPtrStr(snapID),
			WritingWarnings: resumeWritingWarnings(existing, updated),
		}, nil
	})

	type patchContentIn struct {
		DocumentID        string         `json:"documentId" jsonschema:"UUID of the document to patch"`
		ExpectedUpdatedAt string         `json:"expectedUpdatedAt" jsonschema:"Required RFC3339 updatedAt timestamp from the latest get_document response"`
		Patch             map[string]any `json:"patch" jsonschema:"Partial content JSON object containing only the sections or personalInfo fields to update (e.g. {\"skills\": [...]} or {\"personalInfo\": {\"phone\": \"...\"}})"`
		Title             *string        `json:"title,omitempty" jsonschema:"Optional updated title"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "patch_document_content",
		Description: "Safely merge partial section or personalInfo edits onto the latest server document content without overwriting untouched sections. Requires expectedUpdatedAt from the latest get_document response, validates the merged document against schema, creates a pre-edit snapshot, and notifies the live web editor. Text you write should follow get_writing_guidelines; the result lists writingWarnings for wording in text you changed (hints only, never blocking).",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in patchContentIn) (*mcp.CallToolResult, writeOut, error) {
		docID, err := uuid.Parse(strings.TrimSpace(in.DocumentID))
		if err != nil || docID == uuid.Nil {
			return nil, writeOut{}, errs.Validation("INVALID_ID", "documentId must be a valid UUID")
		}
		p, err := requireScope(ctx, agentcontract.ScopeDocsWrite, &docID)
		if err != nil {
			return nil, writeOut{}, err
		}
		if len(in.Patch) == 0 {
			return nil, writeOut{}, errs.Validation("INVALID_PATCH", "patch must be a non-empty JSON object")
		}
		if strings.TrimSpace(in.ExpectedUpdatedAt) == "" {
			return nil, writeOut{}, errs.Validation(
				"EXPECTED_UPDATED_AT_REQUIRED",
				"expectedUpdatedAt is required to prevent overwriting manual edits. Call get_document first to read the latest content and updatedAt, then retry.",
			)
		}
		expectedTime, err := parseOptionalTime(&in.ExpectedUpdatedAt)
		if err != nil {
			return nil, writeOut{}, err
		}
		patchRaw, err := json.Marshal(in.Patch)
		if err != nil {
			return nil, writeOut{}, errs.Validation("INVALID_JSON", "Invalid patch object")
		}

		// The pre-write read only feeds writing warnings; a failed read never blocks the write.
		before, beforeErr := deps.Docs.Get(ctx, p.UserID, docID)

		client := resolveClientName(p, req)
		snapLabel := fmt.Sprintf("Before MCP: %s – patch_document_content", client)
		updated, snapID, err := deps.Docs.UpdateWithSnapshot(ctx, p.UserID, docID, docapp.UpdateCommand{
			Title:             in.Title,
			ContentPatch:      patchRaw,
			IsGuest:           p.IsAnonymous,
			ExpectedUpdatedAt: expectedTime,
			AutoSnapshotLabel: &snapLabel,
		})
		if err != nil {
			recordAudit(ctx, deps.Agents, p, req, "patch_document_content", &docID, nil, "error")
			return nil, writeOut{}, err
		}
		recordAudit(ctx, deps.Agents, p, req, "patch_document_content", &docID, snapID, "ok")
		out := writeOut{Document: toDocumentDTO(updated), VersionID: uuidPtrStr(snapID)}
		if beforeErr == nil {
			out.WritingWarnings = resumeWritingWarnings(before, updated)
		}
		return nil, out, nil
	})

	type updateDesignIn struct {
		DocumentID        string         `json:"documentId" jsonschema:"UUID of the document to update"`
		TemplateID        *string        `json:"templateId,omitempty" jsonschema:"Template ID from list_templates"`
		DesignConfig      map[string]any `json:"designConfig,omitempty" jsonschema:"Only the design settings to change; the others stay as they are. null puts a setting back to the template's own value"`
		ExpectedUpdatedAt *string        `json:"expectedUpdatedAt,omitempty" jsonschema:"Optional RFC3339 timestamp for optimistic concurrency check"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "update_document_design",
		Description: "Change a document's templateId or some of its designConfig settings, with automatic version snapshot. Settings that are not given stay as they are.",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in updateDesignIn) (*mcp.CallToolResult, writeOut, error) {
		docID, err := uuid.Parse(strings.TrimSpace(in.DocumentID))
		if err != nil || docID == uuid.Nil {
			return nil, writeOut{}, errs.Validation("INVALID_ID", "documentId must be a valid UUID")
		}
		p, err := requireScope(ctx, agentcontract.ScopeDocsWrite, &docID)
		if err != nil {
			return nil, writeOut{}, err
		}
		if in.TemplateID != nil {
			if err := templates.Check(*in.TemplateID); err != nil {
				return nil, writeOut{}, err
			}
		}
		var designRaw json.RawMessage
		if len(in.DesignConfig) > 0 {
			designRaw, _ = json.Marshal(in.DesignConfig)
		}
		expectedTime, err := parseOptionalTime(in.ExpectedUpdatedAt)
		if err != nil {
			return nil, writeOut{}, err
		}
		client := resolveClientName(p, req)
		snapLabel := fmt.Sprintf("Before MCP: %s – update_document_design", client)
		updated, snapID, err := deps.Docs.UpdateWithSnapshot(ctx, p.UserID, docID, docapp.UpdateCommand{
			TemplateID:        in.TemplateID,
			DesignPatch:       designRaw,
			IsGuest:           p.IsAnonymous,
			ExpectedUpdatedAt: expectedTime,
			AutoSnapshotLabel: &snapLabel,
		})
		if err != nil {
			recordAudit(ctx, deps.Agents, p, req, "update_document_design", &docID, nil, "error")
			return nil, writeOut{}, err
		}
		recordAudit(ctx, deps.Agents, p, req, "update_document_design", &docID, snapID, "ok")
		return nil, writeOut{Document: toDocumentDTO(updated), VersionID: uuidPtrStr(snapID)}, nil
	})

	type restoreIn struct {
		DocumentID string `json:"documentId" jsonschema:"UUID of the document"`
		VersionID  string `json:"versionId" jsonschema:"UUID of the snapshot version to restore"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "restore_version",
		Description: "Restore a document to a prior version snapshot (saving a new pre-restore snapshot first).",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in restoreIn) (*mcp.CallToolResult, writeOut, error) {
		docID, err := uuid.Parse(strings.TrimSpace(in.DocumentID))
		if err != nil || docID == uuid.Nil {
			return nil, writeOut{}, errs.Validation("INVALID_ID", "documentId must be a valid UUID")
		}
		verID, err := uuid.Parse(strings.TrimSpace(in.VersionID))
		if err != nil || verID == uuid.Nil {
			return nil, writeOut{}, errs.Validation("INVALID_VERSION_ID", "versionId must be a valid UUID")
		}
		p, err := requireScope(ctx, agentcontract.ScopeDocsWrite, &docID)
		if err != nil {
			return nil, writeOut{}, err
		}
		client := resolveClientName(p, req)
		snapLabel := fmt.Sprintf("Before MCP: %s – restore_version", client)
		restored, snapID, err := deps.Docs.RestoreVersion(ctx, p.UserID, docID, verID, &snapLabel)
		if err != nil {
			recordAudit(ctx, deps.Agents, p, req, "restore_version", &docID, nil, "error")
			return nil, writeOut{}, err
		}
		recordAudit(ctx, deps.Agents, p, req, "restore_version", &docID, snapID, "ok")
		return nil, writeOut{Document: toDocumentDTO(restored), VersionID: uuidPtrStr(snapID)}, nil
	})
}

func registerResources(s *mcp.Server) {
	s.AddResource(&mcp.Resource{
		URI:         "ezcv://schema/resume-content",
		Name:        "resume-content-schema",
		Title:       "EzCV Resume Content JSON Schema",
		Description: "JSON Schema generated from frontend Zod CvContentSchema",
		MIMEType:    "application/schema+json",
	}, func(_ context.Context, req *mcp.ReadResourceRequest) (*mcp.ReadResourceResult, error) {
		return &mcp.ReadResourceResult{
			Contents: []*mcp.ResourceContents{{
				URI:      req.Params.URI,
				MIMEType: "application/schema+json",
				Text:     domain.RawContentSchema(domain.DocTypeResume),
			}},
		}, nil
	})

	s.AddResource(&mcp.Resource{
		URI:         "ezcv://schema/cover-letter-content",
		Name:        "cover-letter-content-schema",
		Title:       "EzCV Cover Letter Content JSON Schema",
		Description: "JSON Schema generated from frontend Zod CoverLetterContentSchema",
		MIMEType:    "application/schema+json",
	}, func(_ context.Context, req *mcp.ReadResourceRequest) (*mcp.ReadResourceResult, error) {
		return &mcp.ReadResourceResult{
			Contents: []*mcp.ResourceContents{{
				URI:      req.Params.URI,
				MIMEType: "application/schema+json",
				Text:     domain.RawContentSchema(domain.DocTypeCoverLetter),
			}},
		}, nil
	})
}

func registerPrompts(s *mcp.Server) {
	s.AddPrompt(&mcp.Prompt{
		Name:        "tailor_resume_to_jd",
		Title:       "Tailor Resume to Job Description",
		Description: "Guide the agent to fetch a resume, align its bullets with Google's XYZ formula and ATS keywords, and update it safely.",
		Arguments: []*mcp.PromptArgument{
			{Name: "documentId", Description: "UUID of the resume document", Required: true},
			{Name: "jobDescription", Description: "Target job description text", Required: true},
		},
	}, func(_ context.Context, req *mcp.GetPromptRequest) (*mcp.GetPromptResult, error) {
		docID := req.Params.Arguments["documentId"]
		jd := req.Params.Arguments["jobDescription"]
		msg := fmt.Sprintf(
			"1. Call get_document with id=%q.\n2. Call get_content_schema if needed.\n3. Rewrite summary and experience/project highlights using Google's XYZ formula ('Accomplished [X] as measured by [Y], by doing [Z]') aligned with this JD without fabricating experience:\n\n%s\n\n4. Prefer patch_document_content (for edited sections only) or validate_cv_content + update_document_content passing expectedUpdatedAt from step 1.",
			docID, jd,
		) + "\n\n" + writingrules.PromptBrief("en")
		return &mcp.GetPromptResult{
			Description: "Tailor EzCV resume to target JD",
			Messages: []*mcp.PromptMessage{{
				Role:    "user",
				Content: &mcp.TextContent{Text: msg},
			}},
		}, nil
	})

	s.AddPrompt(&mcp.Prompt{
		Name:        "write_cover_letter",
		Title:       "Write Tailored Cover Letter",
		Description: "Guide the agent to read a resume and create or update a matching cover letter.",
		Arguments: []*mcp.PromptArgument{
			{Name: "resumeId", Description: "UUID of the source resume", Required: true},
			{Name: "company", Description: "Target company name", Required: true},
			{Name: "roleTitle", Description: "Target role title", Required: true},
			{Name: "jobDescription", Description: "Target job description text", Required: true},
		},
	}, func(_ context.Context, req *mcp.GetPromptRequest) (*mcp.GetPromptResult, error) {
		msg := fmt.Sprintf(
			"1. Call get_document(id=%q) to read the candidate's factual experience.\n2. Call get_content_schema(docType='cover_letter').\n3. Draft a concise 3-paragraph cover letter for %s at %s matching this JD:\n\n%s\n\n4. Call create_document(docType='cover_letter', linkedResumeId=%q, ...).",
			req.Params.Arguments["resumeId"],
			req.Params.Arguments["roleTitle"],
			req.Params.Arguments["company"],
			req.Params.Arguments["jobDescription"],
			req.Params.Arguments["resumeId"],
		) + "\n\n" + writingrules.PromptBrief("en")
		return &mcp.GetPromptResult{
			Description: "Draft cover letter from EzCV resume",
			Messages: []*mcp.PromptMessage{{
				Role:    "user",
				Content: &mcp.TextContent{Text: msg},
			}},
		}, nil
	})
}

// resumeWritingWarnings lints only the resume text that changed between two saved versions.
func resumeWritingWarnings(before, after domain.Document) []writingrules.Finding {
	if after.DocType != domain.DocTypeResume {
		return nil
	}
	return writingrules.LintChanges(decodeContentMap(before.Content), decodeContentMap(after.Content))
}

func decodeContentMap(raw json.RawMessage) map[string]any {
	m := map[string]any{}
	_ = json.Unmarshal(raw, &m)
	return m
}

func requireScope(ctx context.Context, scope string, docID *uuid.UUID) (auth.Principal, error) {
	p, ok := auth.PrincipalFromContext(ctx)
	if !ok || p.UserID == uuid.Nil {
		return auth.Principal{}, errs.Unauthorized("AUTH_REQUIRED", "Authentication token is required for this tool")
	}
	if !auth.HasScope(ctx, scope) {
		return auth.Principal{}, errs.Forbidden("INSUFFICIENT_SCOPE", "Token lacks required scope: "+scope, nil)
	}
	if docID != nil && p.DocumentID != nil && *p.DocumentID != *docID {
		return auth.Principal{}, errs.Forbidden("DOCUMENT_SCOPE_MISMATCH", "This pairing token is scoped to a specific document", nil)
	}
	return p, nil
}

func resolveClientName(p auth.Principal, req *mcp.CallToolRequest) string {
	if req != nil && req.Session != nil {
		if initParams := req.Session.InitializeParams(); initParams != nil && initParams.ClientInfo != nil && strings.TrimSpace(initParams.ClientInfo.Name) != "" {
			return strings.TrimSpace(initParams.ClientInfo.Name)
		}
	}
	if strings.TrimSpace(p.ClientName) != "" {
		return strings.TrimSpace(p.ClientName)
	}
	return "MCP Agent"
}

func recordAudit(ctx context.Context, agents agentcontract.AuditRecorder, p auth.Principal, req *mcp.CallToolRequest, toolName string, targetID, versionID *uuid.UUID, status string) {
	if agents == nil {
		return
	}
	client := resolveClientName(p, req)
	agents.RecordAudit(ctx, agentcontract.AuditLog{
		UserID:     p.UserID,
		TokenID:    p.TokenID,
		ClientName: &client,
		ToolName:   toolName,
		TargetID:   targetID,
		VersionID:  versionID,
		Status:     status,
	})
}

func parseOptionalTime(raw *string) (*time.Time, error) {
	if raw == nil || strings.TrimSpace(*raw) == "" {
		return nil, nil
	}
	t, err := time.Parse(time.RFC3339Nano, strings.TrimSpace(*raw))
	if err != nil {
		t, err = time.Parse(time.RFC3339, strings.TrimSpace(*raw))
		if err != nil {
			return nil, errs.Validation("INVALID_TIMESTAMP", "expectedUpdatedAt must be an RFC3339 timestamp")
		}
	}
	return &t, nil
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
