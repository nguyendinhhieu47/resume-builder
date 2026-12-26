package mcpdelivery

import (
	"context"
	"encoding/json"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/templates"
)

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
