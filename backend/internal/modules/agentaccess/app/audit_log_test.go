package app

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

type failingAuditRepo struct{ *memAuditRepo }

func (failingAuditRepo) Create(context.Context, domain.AuditLog) (domain.AuditLog, error) {
	return domain.AuditLog{}, errors.New("permission denied for table agent_audit_logs")
}

// Activity polling reads audit rows, so a failed audit write must be visible
// in the logs instead of silently disabling the "agent edited your CV" notice.
func TestRecordAudit_LogsWriteFailure(t *testing.T) {
	var buf bytes.Buffer
	prev := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&buf, nil)))
	t.Cleanup(func() { slog.SetDefault(prev) })

	svc := NewService(uow.Noop{}, newMemAgentTokenRepo(), failingAuditRepo{&memAuditRepo{}}, nil)
	svc.RecordAudit(context.Background(), domain.AuditLog{UserID: uuid.New(), ToolName: "update_resume"})

	out := buf.String()
	for _, want := range []string{"level=WARN", "record agent audit log failed", "update_resume", "permission denied"} {
		if !strings.Contains(out, want) {
			t.Fatalf("log output %q does not contain %q", out, want)
		}
	}
}

func TestRecordAudit_NoLogOnSuccess(t *testing.T) {
	var buf bytes.Buffer
	prev := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&buf, nil)))
	t.Cleanup(func() { slog.SetDefault(prev) })

	audits := &memAuditRepo{}
	svc := NewService(uow.Noop{}, newMemAgentTokenRepo(), audits, nil)
	svc.RecordAudit(context.Background(), domain.AuditLog{UserID: uuid.New(), ToolName: "update_resume"})

	if len(audits.logs) != 1 || buf.Len() != 0 {
		t.Fatalf("audits = %d, log %q; want one row and no log", len(audits.logs), buf.String())
	}
}
