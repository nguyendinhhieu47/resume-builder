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
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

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
