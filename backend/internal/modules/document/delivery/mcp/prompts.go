package mcpdelivery

import (
	"context"
	"fmt"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/writingrules"
)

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
