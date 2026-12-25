package httpdelivery

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"reflect"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/auth"
)

type fakeCredits struct {
	orderService
	overview app.Overview
	page     app.HistoryPage

	gotUser   uuid.UUID
	gotIP     string
	gotBefore int64
}

func (f *fakeCredits) Overview(_ context.Context, userID uuid.UUID, clientIP string) (app.Overview, error) {
	f.gotUser, f.gotIP = userID, clientIP
	return f.overview, nil
}

func (f *fakeCredits) History(_ context.Context, userID uuid.UUID, before int64) (app.HistoryPage, error) {
	f.gotUser, f.gotBefore = userID, before
	return f.page, nil
}

func get(t *testing.T, f *fakeCredits, path string, userID uuid.UUID, want int) map[string]any {
	t.Helper()
	req := httptest.NewRequestWithContext(auth.WithUserID(t.Context(), userID), http.MethodGet, path, http.NoBody)
	req.RemoteAddr = "203.0.113.7:4711"
	rec := httptest.NewRecorder()
	NewHandler(f).Routes().ServeHTTP(rec, req)
	if rec.Code != want {
		t.Fatalf("GET %s: status %d, want %d, body %s", path, rec.Code, want, rec.Body)
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	return body
}

func TestCredits(t *testing.T) {
	id := uuid.New()
	resumes := time.Date(2026, 12, 31, 17, 0, 0, 0, time.UTC)
	f := &fakeCredits{overview: app.Overview{Configured: true, Available: true, Free: 2, Paid: 27, Next: domain.KindFree}}
	got := get(t, f, "/credits", id, http.StatusOK)
	if want := map[string]any{
		"configured": true, "available": true, "reason": nil, "free": 2.0, "paid": 27.0, "next": "free",
		"trialExhausted": false, "trialPending": false, "trialUsedBefore": false, "resumesAt": nil, "unlimited": false,
	}; !reflect.DeepEqual(got, want) {
		t.Fatalf("body = %v, want %v", got, want)
	}
	if f.gotUser != id || f.gotIP != "203.0.113.7" {
		t.Fatalf("asked for %s from %q", f.gotUser, f.gotIP)
	}

	f.overview = app.Overview{Reason: "AI_BUDGET_REACHED", ResumesAt: &resumes, TrialExhausted: true, TrialPending: true, TrialUsedBefore: true, Unlimited: true}
	got = get(t, f, "/credits", id, http.StatusOK)
	if got["reason"] != "AI_BUDGET_REACHED" || got["resumesAt"] != "2026-12-31T17:00:00Z" || got["next"] != nil ||
		got["available"] != false || got["trialExhausted"] != true || got["trialPending"] != true || got["trialUsedBefore"] != true || got["unlimited"] != true || got["configured"] != false {
		t.Fatalf("body = %v", got)
	}
}

func TestHistory(t *testing.T) {
	at := time.Date(2026, 12, 25, 10, 0, 0, 0, time.FixedZone("", 7*3600))
	f := &fakeCredits{page: app.HistoryPage{Next: 41, Items: []domain.HistoryItem{
		{ID: 42, Reason: domain.ReasonHold, Kind: domain.KindFree, Delta: -1, At: at, Feature: domain.FeatureReview},
		{ID: 41, Reason: domain.ReasonPurchase, Kind: domain.KindPaid, Delta: 30, At: at, Pack: domain.PackSmall, OrderCode: "EZCV7K2M9PQR"},
	}}}
	got := get(t, f, "/history?cursor=43", uuid.New(), http.StatusOK)
	if want := map[string]any{
		"nextCursor": "41",
		"items": []any{
			map[string]any{"id": "42", "reason": "hold", "kind": "free", "delta": -1.0, "createdAt": "2026-12-25T03:00:00Z", "pack": nil, "orderCode": nil, "feature": "review"},
			map[string]any{"id": "41", "reason": "purchase", "kind": "paid", "delta": 30.0, "createdAt": "2026-12-25T03:00:00Z", "pack": "small", "orderCode": "EZCV7K2M9PQR", "feature": nil},
		},
	}; !reflect.DeepEqual(got, want) {
		t.Fatalf("body = %v, want %v", got, want)
	}
	if f.gotBefore != 43 {
		t.Fatalf("before = %d", f.gotBefore)
	}

	f.page = app.HistoryPage{}
	got = get(t, f, "/history", uuid.New(), http.StatusOK)
	if items, ok := got["items"].([]any); !ok || len(items) != 0 || got["nextCursor"] != nil || f.gotBefore != 0 {
		t.Fatalf("empty history = %v", got)
	}
	for _, bad := range []string{"abc", "0", "-1", "1.5", "99999999999999999999"} {
		if got := get(t, f, "/history?cursor="+bad, uuid.New(), http.StatusBadRequest); got["code"] != "INVALID_CURSOR" {
			t.Errorf("cursor %q = %v", bad, got)
		}
	}
}

func TestSessionRequired(t *testing.T) {
	for _, path := range []string{"/credits", "/history"} {
		if got := get(t, &fakeCredits{}, path, uuid.Nil, http.StatusUnauthorized); got["code"] != "UNAUTHORIZED" {
			t.Errorf("%s = %v", path, got)
		}
	}
}
