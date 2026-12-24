package httpdelivery

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
)

func send(t *testing.T, h *Handler, method, path, body, token string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequestWithContext(t.Context(), method, path, strings.NewReader(body))
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	h.Routes().ServeHTTP(rec, req)
	return rec
}

func wantAnswer(t *testing.T, rec *httptest.ResponseRecorder, status int, code string) {
	t.Helper()
	if rec.Code != status || (code != "" && !strings.Contains(rec.Body.String(), `"code":"`+code+`"`)) {
		t.Fatalf("= %d %s, want %d %s", rec.Code, rec.Body.String(), status, code)
	}
}

var accountCalls = []struct{ method, path, body string }{
	{http.MethodPatch, "/profile", `{"name":"An"}`},
	{http.MethodPost, "/email/change", `{"newEmail":"new@example.com","currentPassword":"wrong"}`},
	{http.MethodPost, "/email/change/resend", `{}`},
	{http.MethodPost, "/email/change/confirm", `{"code":"000000"}`},
	{http.MethodDelete, "/email/change", ``},
	{http.MethodPost, "/password/change", `{"currentPassword":"wrong","newPassword":"new-password"}`},
	{http.MethodPost, "/sessions/revoke-others", ``},
	{http.MethodPost, "/account/delete", `{"currentPassword":"wrong"}`},
}

// The cached check still answers "valid" after the sessions were ended; every
// account endpoint asks the uncached one.
func TestAccountEndpoints_CheckTheSessionUncached(t *testing.T) {
	h, _ := newEmailHandler(RateLimiters{})
	h.userCheck = func(context.Context, uuid.UUID) (middleware.SessionState, error) {
		return middleware.SessionState{Exists: true}, nil
	}
	h.WithFreshSessionCheck(func(context.Context, uuid.UUID) (middleware.SessionState, error) {
		return middleware.SessionState{Exists: true, ValidAfter: time.Now().Add(time.Minute)}, nil
	})
	token := accessToken(t)
	for _, c := range accountCalls {
		wantAnswer(t, send(t, h, c.method, c.path, c.body, token), http.StatusUnauthorized, "SESSION_INVALID")
		wantAnswer(t, send(t, h, c.method, c.path, c.body, ""), http.StatusUnauthorized, "UNAUTHORIZED")
	}
}

func TestCurrentPassword_OneLimitForEveryCheck(t *testing.T) {
	store := newCountingStore()
	h, _ := newEmailHandler(RateLimiters{Store: store, CurrentPassword: limit("current_password", 3)})
	token := accessToken(t)
	for _, path := range []string{"/password/change", "/account/delete", "/email/change"} {
		body := `{"currentPassword":"wrong","newPassword":"new-password","newEmail":"new@example.com"}`
		wantAnswer(t, send(t, h, http.MethodPost, path, body, token), http.StatusForbidden, "CURRENT_PASSWORD_WRONG")
	}
	for _, path := range []string{"/password/change", "/account/delete", "/email/change"} {
		// The right password is refused as well: the limit is on checking.
		body := `{"currentPassword":"x","newPassword":"new-password","newEmail":"new@example.com"}`
		wantAnswer(t, send(t, h, http.MethodPost, path, body, token), http.StatusTooManyRequests, "RATE_LIMITED")
	}
}

func TestEmailChange_Limits(t *testing.T) {
	store := newCountingStore()
	h, mail := newEmailHandler(allLimits(store))
	token := accessToken(t)
	change := func(address string) *httptest.ResponseRecorder {
		return send(t, h, http.MethodPost, "/email/change", `{"newEmail":"`+address+`","currentPassword":"x","locale":"vi"}`, token)
	}

	wantAnswer(t, change("an@example.com"), http.StatusUnprocessableEntity, "EMAIL_UNCHANGED")
	if store.hits["email_ip"] != 0 {
		t.Fatalf("a refused press was counted: %v", store.hits)
	}
	rec := change("new@example.com")
	wantAnswer(t, rec, http.StatusOK, "")
	if !strings.Contains(rec.Body.String(), `"pendingEmail":"new@example.com"`) || mail.codes != 1 {
		t.Fatalf("= %s, %d codes", rec.Body.String(), mail.codes)
	}
	// The change code's time has its own field; no confirm code is live here.
	if body := rec.Body.String(); !strings.Contains(body, `"pendingEmailResendAvailableAt":"`) || !strings.Contains(body, `"resendAvailableAt":null`) {
		t.Fatalf("resend times = %s", body)
	}
	wantAnswer(t, change("new@example.com"), http.StatusTooManyRequests, "CODE_COOLDOWN")
	wantAnswer(t, send(t, h, http.MethodPost, "/email/change/resend", `{}`, token), http.StatusTooManyRequests, "CODE_COOLDOWN")
	// The same account limits as the confirm email.
	if store.hits["email_ip"] != 1 || store.hits["email_verify_hour"] != 1 || store.hits["email_verify_day"] != 1 {
		t.Fatalf("hits = %v", store.hits)
	}

	h.limiters.EmailVerifyHour = ratelimit.Policy{Name: "email_verify_hour", Limit: 1, Window: time.Hour}
	h2, mail2 := newEmailHandler(h.limiters)
	wantAnswer(t, send(t, h2, http.MethodPost, "/email/change", `{"newEmail":"new@example.com","currentPassword":"x"}`, token),
		http.StatusTooManyRequests, "EMAIL_LIMIT")
	if mail2.codes != 0 {
		t.Fatal("over the limit nothing is sent")
	}
}
