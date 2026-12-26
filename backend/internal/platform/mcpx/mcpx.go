// Package mcpx holds what the MCP tools of every module share: who calls, and with which client.
package mcpx

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/auth"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// RequireScope returns the caller, or refuses one who is not signed in or whose token lacks scope.
func RequireScope(ctx context.Context, scope string) (auth.Principal, error) {
	p, ok := auth.PrincipalFromContext(ctx)
	if !ok || p.UserID == uuid.Nil {
		return auth.Principal{}, errs.Unauthorized("AUTH_REQUIRED", "Authentication token is required for this tool")
	}
	if !auth.HasScope(ctx, scope) {
		return auth.Principal{}, errs.Forbidden("INSUFFICIENT_SCOPE", "Token lacks required scope: "+scope, nil)
	}
	return p, nil
}

// ClientName is what the client calls itself, else the name of the token.
func ClientName(p auth.Principal, req *mcp.CallToolRequest) string {
	if req != nil && req.Session != nil {
		if init := req.Session.InitializeParams(); init != nil && init.ClientInfo != nil {
			if name := strings.TrimSpace(init.ClientInfo.Name); name != "" {
				return name
			}
		}
	}
	if name := strings.TrimSpace(p.ClientName); name != "" {
		return name
	}
	return "MCP Agent"
}
