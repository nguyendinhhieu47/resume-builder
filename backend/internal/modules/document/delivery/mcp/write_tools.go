package mcpdelivery

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	agentcontract "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/contract"
	docapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/mcpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/templates"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/writingrules"
)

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

		client := mcpx.ClientName(p, req)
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

		client := mcpx.ClientName(p, req)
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
				// A CV may keep a template that is no longer offered.
				current, getErr := deps.Docs.Get(ctx, p.UserID, docID)
				if getErr != nil || current.TemplateID != strings.TrimSpace(*in.TemplateID) {
					return nil, writeOut{}, err
				}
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
		client := mcpx.ClientName(p, req)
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
		client := mcpx.ClientName(p, req)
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
