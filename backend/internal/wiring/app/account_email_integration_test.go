//go:build integration

package app

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
)

var mailedCode = regexp.MustCompile(`(?m)^\d{6}$`)

// Register, confirm and reset through the real router. Email goes to the
// development log transport, where the test reads the codes.
func TestRouter_ConfirmEmailAndResetPassword(t *testing.T) {
	t.Setenv("EMAIL_DRIVER", "")
	t.Setenv("EMAIL_FROM", "")
	pool := pgtest.New(t)
	cfg := testConfig(t, pool.Config().ConnString(), false)
	var logs bytes.Buffer
	router := newTestRouter(t, cfg, slog.New(slog.NewJSONHandler(&logs, nil)), pool)

	call := func(h http.Handler, method, path, token, body string, want int) map[string]any {
		t.Helper()
		req := httptest.NewRequestWithContext(t.Context(), method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Accept", "application/json, text/event-stream")
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("%s %s: status %d, want %d, body %s", method, path, rec.Code, want, rec.Body.String())
		}
		out := map[string]any{}
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		return out
	}
	// lastCode is the code of the newest message in the log.
	lastCode := func() string {
		t.Helper()
		var code string
		for _, line := range strings.Split(logs.String(), "\n") {
			var entry struct{ Text string }
			if json.Unmarshal([]byte(line), &entry) == nil {
				if found := mailedCode.FindString(entry.Text); found != "" {
					code = found
				}
			}
		}
		if code == "" {
			t.Fatalf("no code in the log: %s", logs.String())
		}
		return code
	}

	const api = "/api/v1/auth"
	registered := call(router, http.MethodPost, api+"/register", "",
		`{"name":"An Nguyen","email":"an@example.com","password":"old-password","locale":"vi"}`, http.StatusCreated)
	access, _ := registered["accessToken"].(string)
	user, _ := registered["user"].(map[string]any)
	if registered["verificationSent"] != true || user["emailVerified"] != false || user["emailServiceEnabled"] != true {
		t.Fatalf("register = %v", registered)
	}

	me := call(router, http.MethodGet, api+"/me", access, "", http.StatusOK)
	if pending, ok := me["pendingEmail"]; !ok || pending != nil || me["resendAvailableAt"] == nil {
		t.Fatalf("me = %v", me)
	}
	if from, ok := me["pendingEmailResendAvailableAt"]; !ok || from != nil {
		t.Fatalf("no change is pending: me = %v", me)
	}
	cooldown := call(router, http.MethodPost, api+"/email/verification/send", access, `{"locale":"vi"}`, http.StatusTooManyRequests)
	if cooldown["code"] != "CODE_COOLDOWN" {
		t.Fatalf("send = %v", cooldown)
	}
	confirmed := call(router, http.MethodPost, api+"/email/verification/confirm", access, `{"code":"`+lastCode()+`"}`, http.StatusOK)
	if confirmed["emailVerified"] != true {
		t.Fatalf("confirm = %v", confirmed)
	}
	again := call(router, http.MethodPost, api+"/email/verification/confirm", access, `{"code":"`+lastCode()+`"}`, http.StatusConflict)
	if again["code"] != "EMAIL_ALREADY_VERIFIED" {
		t.Fatalf("second confirm = %v", again)
	}

	pat, _ := call(router, http.MethodPost, "/api/v1/me/tokens", access, `{"name":"agent"}`, http.StatusCreated)["rawToken"].(string)
	const listTools = `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`
	call(router, http.MethodPost, "/mcp", pat, listTools, http.StatusOK)
	call(router, http.MethodPost, "/mcp", access, listTools, http.StatusOK)

	call(router, http.MethodPost, api+"/password/forgot", "", `{"email":"an@example.com","locale":"vi"}`, http.StatusAccepted)
	call(router, http.MethodPost, api+"/password/reset", "",
		`{"email":"an@example.com","code":"`+lastCode()+`","newPassword":"new-password","locale":"vi"}`, http.StatusNoContent)

	// A second instance, so that no session state is cached from before.
	fresh := newTestRouter(t, cfg, slog.New(slog.DiscardHandler), pool)
	refused := call(fresh, http.MethodGet, api+"/me", access, "", http.StatusUnauthorized)
	if refused["code"] != "SESSION_INVALID" {
		t.Fatalf("old access token = %v", refused)
	}
	call(fresh, http.MethodPost, "/mcp", access, listTools, http.StatusUnauthorized)
	call(fresh, http.MethodPost, "/mcp", pat, listTools, http.StatusUnauthorized)
	call(fresh, http.MethodPost, api+"/refresh", "", `{"refreshToken":"`+registered["refreshToken"].(string)+`"}`, http.StatusUnauthorized)
	call(fresh, http.MethodPost, api+"/login", "", `{"email":"an@example.com","password":"old-password"}`, http.StatusUnauthorized)
	signedIn := call(fresh, http.MethodPost, api+"/login", "", `{"email":"an@example.com","password":"new-password"}`, http.StatusOK)
	token, _ := signedIn["accessToken"].(string)
	if me := call(fresh, http.MethodGet, api+"/me", token, "", http.StatusOK); me["emailVerified"] != true {
		t.Fatalf("me after reset = %v", me)
	}
}

func TestRouter_DailyCodeLimit(t *testing.T) {
	t.Setenv("EMAIL_DAILY_CODE_LIMIT", "1")
	c, pool := newAPIClient(t)
	register := func(name string) map[string]any {
		return c.call(http.MethodPost, authAPI+"/register", "",
			`{"name":"An Nguyen","email":"`+name+`@example.com","password":"old-password"}`, http.StatusCreated)
	}
	if got := register("first"); got["verificationSent"] != true {
		t.Fatalf("first = %v", got["verificationSent"])
	}
	second := register("second")
	if second["verificationSent"] != false {
		t.Fatalf("second = %v", second["verificationSent"])
	}
	token, _ := second["accessToken"].(string)
	for path, body := range map[string]string{
		"/email/verification/send": `{}`,
		"/email/change":            `{"newEmail":"new@example.com","currentPassword":"old-password"}`,
	} {
		got := c.call(http.MethodPost, authAPI+path, token, body, http.StatusServiceUnavailable)
		if wait, _ := got["retryAfterSeconds"].(float64); got["code"] != "EMAIL_DAILY_LIMIT" || wait <= 0 || wait > 24*60*60 {
			t.Fatalf("%s = %v", path, got)
		}
	}
	c.call(http.MethodPost, authAPI+"/password/forgot", "", `{"email":"second@example.com"}`, http.StatusAccepted)
	var codes int
	if err := pool.QueryRow(t.Context(), "SELECT count(*) FROM email_challenges WHERE purpose = 'reset_password'").Scan(&codes); err != nil || codes != 1 {
		t.Fatalf("reset codes = %d, %v", codes, err)
	}
}
