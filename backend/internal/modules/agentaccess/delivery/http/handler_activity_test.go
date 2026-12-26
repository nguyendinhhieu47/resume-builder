package httpdelivery

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

type memAudits struct {
	logs []domain.AuditLog
}

func (r *memAudits) Create(_ context.Context, l domain.AuditLog) (domain.AuditLog, error) {
	r.logs = append(r.logs, l)
	return l, nil
}

func (r *memAudits) ListByUser(_ context.Context, userID uuid.UUID, limit int) ([]domain.AuditLog, error) {
	out := []domain.AuditLog{}
	for i := len(r.logs) - 1; i >= 0 && len(out) < limit; i-- {
		if r.logs[i].UserID == userID {
			out = append(out, r.logs[i])
		}
	}
	return out, nil
}

func (r *memAudits) ListByUserSince(_ context.Context, userID uuid.UUID, since time.Time, limit int) ([]domain.AuditLog, error) {
	out := []domain.AuditLog{}
	for _, l := range r.logs {
		if l.UserID == userID && l.CreatedAt.After(since) && len(out) < limit {
			out = append(out, l)
		}
	}
	return out, nil
}

type activityResponse struct {
	Items []struct {
		ToolName string `json:"toolName"`
	} `json:"items"`
	NextSince *string `json:"nextSince"`
	Cursor    *string `json:"cursor"`
}

func getActivity(t *testing.T, h *Handler, uid uuid.UUID, query url.Values) (int, activityResponse) {
	t.Helper()
	ctx := middleware.WithUserID(context.Background(), uid)
	req := httptest.NewRequestWithContext(ctx, http.MethodGet, "/agent/activity?"+query.Encode(), nil)
	rec := httptest.NewRecorder()
	h.ListActivity(rec, req)
	var out activityResponse
	if rec.Code == http.StatusOK {
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			t.Fatalf("decode: %v", err)
		}
	}
	return rec.Code, out
}

func TestListActivity_SinceReturnsNewerOnly(t *testing.T) {
	uid := uuid.New()
	base := time.Date(2026, 12, 18, 10, 0, 0, 0, time.UTC)
	audits := &memAudits{logs: []domain.AuditLog{
		{UserID: uid, ToolName: "a", CreatedAt: base},
		{UserID: uid, ToolName: "b", CreatedAt: base.Add(time.Second)},
		{UserID: uid, ToolName: "c", CreatedAt: base.Add(2 * time.Second).Add(123456789 * time.Nanosecond)},
		{UserID: uuid.New(), ToolName: "other-user", CreatedAt: base.Add(3 * time.Second)},
	}}
	h := NewHandler(app.NewService(uow.Noop{}, nil, audits, nil))

	since := base.Format(time.RFC3339Nano)
	code, got := getActivity(t, h, uid, url.Values{"since": {since}})
	if code != http.StatusOK {
		t.Fatalf("status = %d", code)
	}
	if len(got.Items) != 2 || got.Items[0].ToolName != "b" || got.Items[1].ToolName != "c" {
		t.Fatalf("expected [b c] oldest first, got %+v", got.Items)
	}
	if got.NextSince == nil || *got.NextSince != "2026-12-18T10:00:02.123456789Z" {
		t.Fatalf("nextSince = %v", got.NextSince)
	}

	// Caught up: empty page echoes the cursor back.
	_, caughtUp := getActivity(t, h, uid, url.Values{"since": {*got.NextSince}})
	if len(caughtUp.Items) != 0 || caughtUp.NextSince == nil || *caughtUp.NextSince != *got.NextSince {
		t.Fatalf("expected empty page echoing cursor, got %+v", caughtUp)
	}

	// limit caps the page.
	_, limited := getActivity(t, h, uid, url.Values{"since": {since}, "limit": {"1"}})
	if len(limited.Items) != 1 || limited.Items[0].ToolName != "b" {
		t.Fatalf("expected only [b], got %+v", limited.Items)
	}
}

func TestListActivity_WithoutSinceKeepsLegacyShape(t *testing.T) {
	uid := uuid.New()
	audits := &memAudits{logs: []domain.AuditLog{{UserID: uid, ToolName: "a", CreatedAt: time.Now()}}}
	h := NewHandler(app.NewService(uow.Noop{}, nil, audits, nil))
	code, got := getActivity(t, h, uid, url.Values{})
	if code != http.StatusOK || len(got.Items) != 1 || got.NextSince != nil {
		t.Fatalf("code=%d got=%+v", code, got)
	}
}

func TestListActivity_CursorIsServerDerived(t *testing.T) {
	uid := uuid.New()
	newest := time.Date(2026, 12, 18, 10, 0, 5, 0, time.UTC)
	audits := &memAudits{logs: []domain.AuditLog{
		{UserID: uid, ToolName: "old", CreatedAt: newest.Add(-time.Minute)},
		{UserID: uid, ToolName: "new", CreatedAt: newest},
	}}
	h := NewHandler(app.NewService(uow.Noop{}, nil, audits, nil))

	// Baseline with rows: newest entry's createdAt.
	_, got := getActivity(t, h, uid, url.Values{"limit": {"1"}})
	if got.Cursor == nil || *got.Cursor != "2026-12-18T10:00:05Z" {
		t.Fatalf("baseline cursor = %v", got.Cursor)
	}

	// Baseline with no rows: server now, not empty.
	before := time.Now().UTC().Add(-time.Second)
	_, empty := getActivity(t, h, uuid.New(), url.Values{})
	if empty.Cursor == nil {
		t.Fatal("cursor must be present for a user with no rows")
	}
	ts, err := time.Parse(time.RFC3339Nano, *empty.Cursor)
	if err != nil || ts.Before(before) {
		t.Fatalf("cursor %v should be server now (err=%v)", *empty.Cursor, err)
	}

	// Empty since page echoes the request's since.
	_, echoed := getActivity(t, h, uid, url.Values{"since": {"2030-01-01T00:00:00Z"}})
	if echoed.Cursor == nil || *echoed.Cursor != "2030-01-01T00:00:00Z" {
		t.Fatalf("cursor = %v", echoed.Cursor)
	}
}

func TestListActivity_RejectsBadParams(t *testing.T) {
	h := NewHandler(app.NewService(uow.Noop{}, nil, &memAudits{}, nil))
	for _, q := range []url.Values{{"since": {"yesterday"}}, {"limit": {"0"}}, {"limit": {"101"}}, {"limit": {"x"}}} {
		if code, _ := getActivity(t, h, uuid.New(), q); code != http.StatusBadRequest {
			t.Fatalf("query %v: status = %d, want 400", q, code)
		}
	}
}
