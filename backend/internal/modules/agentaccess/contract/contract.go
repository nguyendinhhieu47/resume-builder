// Package contract is the agentaccess module's public surface for other modules:
// the agent token scopes and the audit trail recorder used by MCP tools.
package contract

import (
	"context"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/domain"
)

// Scopes an agent token may hold.
const (
	ScopeDocsRead  = domain.ScopeDocsRead
	ScopeDocsWrite = domain.ScopeDocsWrite
	ScopeAppsRead  = domain.ScopeAppsRead
	ScopeAppsWrite = domain.ScopeAppsWrite
)

// AuditLog is one recorded agent tool invocation.
type AuditLog = domain.AuditLog

// AuditRecorder records agent tool invocations; implemented by the agentaccess app service.
type AuditRecorder interface {
	RecordAudit(ctx context.Context, entry AuditLog)
}
