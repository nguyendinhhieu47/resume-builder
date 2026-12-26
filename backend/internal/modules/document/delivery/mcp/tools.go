package mcpdelivery

import (
	"context"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	agentcontract "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/contract"
	docapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/mcpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/auth"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type PDFRenderer interface {
	RenderPDF(ctx context.Context, doc domain.Document, locale string) ([]byte, error)
}

type Dependencies struct {
	Docs        *docapp.Service
	Agents      agentcontract.AuditRecorder
	PDFRenderer PDFRenderer
}

func Register(s *mcp.Server, deps Dependencies) {
	registerPublicTools(s)
	registerReadTools(s, deps)
	registerWriteTools(s, deps)
	registerResources(s)
	registerPrompts(s)
}

// requireScope is mcpx.RequireScope, and refuses a token paired with another document than docID.
func requireScope(ctx context.Context, scope string, docID *uuid.UUID) (auth.Principal, error) {
	p, err := mcpx.RequireScope(ctx, scope)
	if err != nil {
		return auth.Principal{}, err
	}
	if docID != nil && p.DocumentID != nil && *p.DocumentID != *docID {
		return auth.Principal{}, errs.Forbidden("DOCUMENT_SCOPE_MISMATCH", "This pairing token is scoped to a specific document", nil)
	}
	return p, nil
}

func recordAudit(ctx context.Context, agents agentcontract.AuditRecorder, p auth.Principal, req *mcp.CallToolRequest, toolName string, targetID, versionID *uuid.UUID, status string) {
	client := mcpx.ClientName(p, req)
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
