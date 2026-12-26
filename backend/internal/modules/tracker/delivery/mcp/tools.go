package mcpdelivery

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	agentcontract "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/contract"
	trackerapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/auth"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type Dependencies struct {
	Tracker *trackerapp.Service
	Agents  agentcontract.AuditRecorder
}

type ApplicationDTO struct {
	ID             string  `json:"id"`
	ResumeID       *string `json:"resumeId,omitempty"`
	CoverLetterID  *string `json:"coverLetterId,omitempty"`
	Company        string  `json:"company"`
	Position       string  `json:"position"`
	Status         string  `json:"status"`
	JobURL         *string `json:"jobUrl,omitempty"`
	JobDescription *string `json:"jobDescription,omitempty"`
	SalaryRange    *string `json:"salaryRange,omitempty"`
	Notes          *string `json:"notes,omitempty"`
	UpdatedAt      string  `json:"updatedAt"`
}

func Register(s *mcp.Server, deps Dependencies) {
	type listIn struct{}
	type listOut struct {
		Items []ApplicationDTO `json:"items"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "list_applications",
		Description: "List tracked job applications for the current user.",
		Annotations: &mcp.ToolAnnotations{ReadOnlyHint: true},
	}, func(ctx context.Context, _ *mcp.CallToolRequest, _ listIn) (*mcp.CallToolResult, listOut, error) {
		p, err := requireScope(ctx, agentcontract.ScopeAppsRead)
		if err != nil {
			return nil, listOut{}, err
		}
		items, err := deps.Tracker.List(ctx, p.UserID)
		if err != nil {
			return nil, listOut{}, err
		}
		dtos := make([]ApplicationDTO, 0, len(items))
		for _, a := range items {
			dtos = append(dtos, toApplicationDTO(a))
		}
		return nil, listOut{Items: dtos}, nil
	})

	type createIn struct {
		Company        string  `json:"company" jsonschema:"Company name"`
		Position       string  `json:"position" jsonschema:"Role title"`
		Status         string  `json:"status,omitempty" jsonschema:"saved | applied | interviewing | offer | rejected"`
		ResumeID       *string `json:"resumeId,omitempty" jsonschema:"Linked resume UUID"`
		CoverLetterID  *string `json:"coverLetterId,omitempty" jsonschema:"Linked cover letter UUID"`
		JobURL         *string `json:"jobUrl,omitempty" jsonschema:"Job posting URL"`
		JobDescription *string `json:"jobDescription,omitempty" jsonschema:"Job description text"`
		SalaryRange    *string `json:"salaryRange,omitempty" jsonschema:"Optional salary range"`
		Notes          *string `json:"notes,omitempty" jsonschema:"Optional notes"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "create_application",
		Description: "Add a job application to the EzCV job tracker.",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in createIn) (*mcp.CallToolResult, ApplicationDTO, error) {
		p, err := requireScope(ctx, agentcontract.ScopeAppsWrite)
		if err != nil {
			return nil, ApplicationDTO{}, err
		}
		resID, err := parseOptUUID(in.ResumeID)
		if err != nil {
			return nil, ApplicationDTO{}, err
		}
		clID, err := parseOptUUID(in.CoverLetterID)
		if err != nil {
			return nil, ApplicationDTO{}, err
		}
		created, err := deps.Tracker.Create(ctx, domain.NewApplicationParams{
			UserID:         p.UserID,
			ResumeID:       resID,
			CoverLetterID:  clID,
			Company:        in.Company,
			Position:       in.Position,
			Status:         in.Status,
			JobURL:         in.JobURL,
			JobDescription: in.JobDescription,
			SalaryRange:    in.SalaryRange,
			Notes:          in.Notes,
		}, p.IsAnonymous)
		if err != nil {
			recordAudit(ctx, deps.Agents, p, req, "create_application", nil, "error")
			return nil, ApplicationDTO{}, err
		}
		recordAudit(ctx, deps.Agents, p, req, "create_application", &created.ID, "ok")
		return nil, toApplicationDTO(created), nil
	})

	type updateIn struct {
		ID             string  `json:"id" jsonschema:"Application UUID"`
		Company        *string `json:"company,omitempty" jsonschema:"Updated company name"`
		Position       *string `json:"position,omitempty" jsonschema:"Updated role title"`
		Status         *string `json:"status,omitempty" jsonschema:"saved | applied | interviewing | offer | rejected"`
		ResumeID       *string `json:"resumeId,omitempty" jsonschema:"Linked resume UUID; an empty string removes the link"`
		CoverLetterID  *string `json:"coverLetterId,omitempty" jsonschema:"Linked cover letter UUID; an empty string removes the link"`
		JobURL         *string `json:"jobUrl,omitempty" jsonschema:"Job posting URL"`
		JobDescription *string `json:"jobDescription,omitempty" jsonschema:"Job description text"`
		SalaryRange    *string `json:"salaryRange,omitempty" jsonschema:"Salary range"`
		Notes          *string `json:"notes,omitempty" jsonschema:"Notes"`
	}
	mcp.AddTool(s, &mcp.Tool{
		Name:        "update_application",
		Description: "Update status, notes, or linked documents for an existing job application.",
	}, func(ctx context.Context, req *mcp.CallToolRequest, in updateIn) (*mcp.CallToolResult, ApplicationDTO, error) {
		appID, err := uuid.Parse(strings.TrimSpace(in.ID))
		if err != nil || appID == uuid.Nil {
			return nil, ApplicationDTO{}, errs.Validation("INVALID_ID", "id must be a valid UUID")
		}
		p, err := requireScope(ctx, agentcontract.ScopeAppsWrite)
		if err != nil {
			return nil, ApplicationDTO{}, err
		}
		resID, err := parseOptUUID(in.ResumeID)
		if err != nil {
			return nil, ApplicationDTO{}, err
		}
		clID, err := parseOptUUID(in.CoverLetterID)
		if err != nil {
			return nil, ApplicationDTO{}, err
		}
		updated, err := deps.Tracker.Update(ctx, p.UserID, appID, domain.ApplicationPatch{
			ResumeID:       changeOfLink(in.ResumeID, resID),
			CoverLetterID:  changeOfLink(in.CoverLetterID, clID),
			Company:        in.Company,
			Position:       in.Position,
			Status:         in.Status,
			JobURL:         domain.ToGiven(in.JobURL),
			JobDescription: domain.ToGiven(in.JobDescription),
			SalaryRange:    domain.ToGiven(in.SalaryRange),
			Notes:          domain.ToGiven(in.Notes),
		})
		if err != nil {
			recordAudit(ctx, deps.Agents, p, req, "update_application", &appID, "error")
			return nil, ApplicationDTO{}, err
		}
		recordAudit(ctx, deps.Agents, p, req, "update_application", &appID, "ok")
		return nil, toApplicationDTO(updated), nil
	})
}

func requireScope(ctx context.Context, scope string) (auth.Principal, error) {
	p, ok := auth.PrincipalFromContext(ctx)
	if !ok || p.UserID == uuid.Nil {
		return auth.Principal{}, errs.Unauthorized("AUTH_REQUIRED", "Authentication token is required for this tool")
	}
	if !auth.HasScope(ctx, scope) {
		return auth.Principal{}, errs.Forbidden("INSUFFICIENT_SCOPE", "Token lacks required scope: "+scope, nil)
	}
	return p, nil
}

func recordAudit(ctx context.Context, agents agentcontract.AuditRecorder, p auth.Principal, req *mcp.CallToolRequest, toolName string, targetID *uuid.UUID, status string) {
	if agents == nil {
		return
	}
	client := p.ClientName
	if req != nil && req.Session != nil {
		if initParams := req.Session.InitializeParams(); initParams != nil && initParams.ClientInfo != nil && strings.TrimSpace(initParams.ClientInfo.Name) != "" {
			client = strings.TrimSpace(initParams.ClientInfo.Name)
		}
	}
	if client == "" {
		client = "MCP Agent"
	}
	agents.RecordAudit(ctx, agentcontract.AuditLog{
		UserID:     p.UserID,
		TokenID:    p.TokenID,
		ClientName: &client,
		ToolName:   toolName,
		TargetID:   targetID,
		Status:     status,
	})
}

// changeOfLink leaves a link alone that is not in the request and removes one that
// is given as an empty string.
func changeOfLink(raw *string, id *uuid.UUID) domain.Change[uuid.UUID] {
	if raw == nil {
		return domain.Change[uuid.UUID]{}
	}
	return domain.To(id)
}

func parseOptUUID(raw *string) (*uuid.UUID, error) {
	if raw == nil || strings.TrimSpace(*raw) == "" {
		return nil, nil
	}
	id, err := uuid.Parse(strings.TrimSpace(*raw))
	if err != nil || id == uuid.Nil {
		return nil, errs.Validation("INVALID_UUID", "Invalid UUID value")
	}
	return &id, nil
}

func toApplicationDTO(a domain.JobApplication) ApplicationDTO {
	var resID, clID *string
	if a.ResumeID != nil {
		s := a.ResumeID.String()
		resID = &s
	}
	if a.CoverLetterID != nil {
		s := a.CoverLetterID.String()
		clID = &s
	}
	return ApplicationDTO{
		ID:             a.ID.String(),
		ResumeID:       resID,
		CoverLetterID:  clID,
		Company:        a.Company,
		Position:       a.Position,
		Status:         string(a.Status),
		JobURL:         a.JobURL,
		JobDescription: a.JobDescription,
		SalaryRange:    a.SalaryRange,
		Notes:          a.Notes,
		UpdatedAt:      a.UpdatedAt.UTC().Format(time.RFC3339Nano),
	}
}
