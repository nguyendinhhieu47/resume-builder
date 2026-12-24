//go:build integration

package app

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
)

type apiClient struct {
	t      *testing.T
	router http.Handler
}

func (c apiClient) call(method, path, token, body string, want int, header ...string) map[string]any {
	c.t.Helper()
	req := httptest.NewRequestWithContext(c.t.Context(), method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	for i := 0; i+1 < len(header); i += 2 {
		req.Header.Set(header[i], header[i+1])
	}
	rec := httptest.NewRecorder()
	c.router.ServeHTTP(rec, req)
	if rec.Code != want {
		c.t.Fatalf("%s %s: status %d, want %d, body %s", method, path, rec.Code, want, rec.Body.String())
	}
	out := map[string]any{}
	_ = json.Unmarshal(rec.Body.Bytes(), &out)
	return out
}

func newAPIClient(t *testing.T) (apiClient, *pgxpool.Pool) {
	t.Helper()
	t.Setenv("RESEND_API_KEY", "")
	t.Setenv("EMAIL_FROM", "")
	pool := pgtest.New(t)
	cfg := testConfig(t, pool.Config().ConnString(), false)
	return apiClient{t: t, router: newRouter(cfg, slog.New(slog.DiscardHandler), pool)}, pool
}

const authAPI = "/api/v1/auth"

// A token that was just revoked still passes the cached session check for a
// moment. It must not change the account or make anything that outlives it.
func TestRouter_RevokedTokenCannotChangeTheAccount(t *testing.T) {
	c, _ := newAPIClient(t)
	registered := c.call(http.MethodPost, authAPI+"/register", "",
		`{"name":"An Nguyen","email":"an@example.com","password":"old-password"}`, http.StatusCreated)
	stolen, _ := registered["accessToken"].(string)
	// Fills the cache with the state from before the cutoff.
	c.call(http.MethodGet, authAPI+"/me", stolen, "", http.StatusOK)
	// Token times have second precision.
	time.Sleep(1100 * time.Millisecond)

	owner := c.call(http.MethodPost, authAPI+"/login", "", `{"email":"an@example.com","password":"old-password"}`, http.StatusOK)
	ownerToken, _ := owner["accessToken"].(string)
	restarted := c.call(http.MethodPost, authAPI+"/sessions/revoke-others", ownerToken, "", http.StatusOK)
	fresh, _ := restarted["accessToken"].(string)

	c.call(http.MethodGet, authAPI+"/me", stolen, "", http.StatusOK) // the cache still says valid
	for _, call := range []struct{ method, path, body string }{
		{http.MethodPost, authAPI + "/sessions/revoke-others", ``},
		{http.MethodPost, authAPI + "/password/change", `{"currentPassword":"old-password","newPassword":"intruder-password"}`},
		{http.MethodPost, authAPI + "/account/delete", `{"currentPassword":"old-password"}`},
		{http.MethodPost, authAPI + "/email/change", `{"newEmail":"evil@example.com","currentPassword":"old-password"}`},
		{http.MethodPost, authAPI + "/email/change/resend", `{}`},
		{http.MethodPost, authAPI + "/email/change/confirm", `{"code":"000000"}`},
		{http.MethodDelete, authAPI + "/email/change", ``},
		{http.MethodPatch, authAPI + "/profile", `{"username":"intruder"}`},
		{http.MethodPost, "/api/v1/me/tokens", `{"name":"agent"}`},
		{http.MethodPost, "/api/v1/agent/pairings", `{"name":"agent"}`},
	} {
		got := c.call(call.method, call.path, stolen, call.body, http.StatusUnauthorized)
		if got["code"] != "SESSION_INVALID" {
			t.Fatalf("%s %s = %v", call.method, call.path, got)
		}
	}

	c.call(http.MethodPost, "/api/v1/me/tokens", fresh, `{"name":"agent"}`, http.StatusCreated)
	c.call(http.MethodPost, "/api/v1/agent/pairings", fresh, `{"name":"agent"}`, http.StatusCreated)
	c.call(http.MethodPost, authAPI+"/refresh", "", `{"refreshToken":"`+restarted["refreshToken"].(string)+`"}`, http.StatusOK)
}

func TestRouter_DeleteAccountLeavesNoRows(t *testing.T) {
	c, pool := newAPIClient(t)
	// Versions are found by their document: a join would hide any left behind.
	var docID string
	count := func(table, userID string) int {
		t.Helper()
		query, key := "SELECT count(*) FROM "+table+" WHERE user_id = $1", userID
		switch table {
		case "users":
			query = "SELECT count(*) FROM users WHERE id = $1"
		case "document_versions":
			query, key = "SELECT count(*) FROM document_versions WHERE document_id = $1", docID
		}
		var n int
		if err := pool.QueryRow(t.Context(), query, key).Scan(&n); err != nil {
			t.Fatalf("count %s: %v", table, err)
		}
		return n
	}

	registered := c.call(http.MethodPost, authAPI+"/register", "",
		`{"name":"An Nguyen","email":"an@example.com","password":"old-password"}`, http.StatusCreated)
	token, _ := registered["accessToken"].(string)
	user, _ := registered["user"].(map[string]any)
	id, _ := user["id"].(string)

	doc := c.call(http.MethodPost, "/api/v1/documents", token, `{"docType":"resume","title":"CV"}`,
		http.StatusCreated, "Idempotency-Key", "create-cv")
	docID, _ = doc["id"].(string)
	c.call(http.MethodPost, "/api/v1/documents/"+docID+"/versions", token, `{"label":"v1"}`, http.StatusCreated)
	c.call(http.MethodPost, "/api/v1/applications", token, `{"company":"ACME","position":"Dev","resumeId":"`+docID+`"}`, http.StatusCreated)
	c.call(http.MethodPost, "/api/v1/me/tokens", token, `{"name":"agent"}`, http.StatusCreated)
	if _, err := pool.Exec(t.Context(),
		"INSERT INTO agent_audit_logs (user_id, tool_name, status) VALUES ($1, 'list_documents', 'ok')", id); err != nil {
		t.Fatalf("seed audit log: %v", err)
	}
	renamed := c.call(http.MethodPatch, authAPI+"/profile", token, `{"username":"nguyen-an"}`, http.StatusOK)
	if renamed["username"] != "nguyen-an" {
		t.Fatalf("profile = %v", renamed)
	}

	tables := []string{"users", "documents", "document_versions", "job_applications", "agent_tokens",
		"agent_audit_logs", "refresh_tokens", "email_challenges", "former_usernames", "idempotency_keys"}
	for _, table := range tables {
		if count(table, id) == 0 {
			t.Fatalf("%s: nothing seeded", table)
		}
	}

	wrong := c.call(http.MethodPost, authAPI+"/account/delete", token, `{"currentPassword":"nope"}`, http.StatusForbidden)
	if wrong["code"] != "CURRENT_PASSWORD_WRONG" || count("users", id) != 1 || count("documents", id) == 0 {
		t.Fatalf("wrong password = %v", wrong)
	}
	c.call(http.MethodPost, authAPI+"/account/delete", token, `{"currentPassword":"old-password","locale":"vi"}`, http.StatusNoContent)
	for _, table := range tables {
		if n := count(table, id); n != 0 {
			t.Errorf("%s: %d rows left", table, n)
		}
	}
	// The address and the username are free again.
	again := c.call(http.MethodPost, authAPI+"/register", "",
		`{"name":"An Nguyen","email":"an@example.com","password":"old-password"}`, http.StatusCreated)
	c.call(http.MethodPatch, authAPI+"/profile", again["accessToken"].(string), `{"username":"nguyen-an"}`, http.StatusOK)
}
