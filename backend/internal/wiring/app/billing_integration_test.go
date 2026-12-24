//go:build integration

package app

import (
	"net/http"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

const billingAPI = "/api/v1/billing"

func signUp(t *testing.T, c apiClient, email string) (token, id string) {
	t.Helper()
	registered := c.call(http.MethodPost, authAPI+"/register", "",
		`{"name":"An Nguyen","email":"`+email+`","password":"old-password"}`, http.StatusCreated)
	token, _ = registered["accessToken"].(string)
	user, _ := registered["user"].(map[string]any)
	id, _ = user["id"].(string)
	return token, id
}

func confirm(t *testing.T, pool *pgxpool.Pool, id string) {
	t.Helper()
	if _, err := pool.Exec(t.Context(), "UPDATE users SET email_verified_at = now() WHERE id = $1", id); err != nil {
		t.Fatal(err)
	}
}

func TestRouter_CreditsFollowTheAccount(t *testing.T) {
	t.Setenv("GEMINI_API_KEY", "owner-key")
	c, pool := newAPIClient(t)
	c.call(http.MethodGet, billingAPI+"/credits", "", "", http.StatusUnauthorized)

	guest, _ := c.call(http.MethodPost, authAPI+"/guest", "", "", http.StatusCreated)["accessToken"].(string)
	if got := c.call(http.MethodGet, billingAPI+"/credits", guest, "", http.StatusOK); got["reason"] != "REGISTRATION_REQUIRED" || got["available"] != false {
		t.Fatalf("guest = %v", got)
	}

	token, id := signUp(t, c, "an@example.com")
	if got := c.call(http.MethodGet, billingAPI+"/credits", token, "", http.StatusOK); got["reason"] != "EMAIL_NOT_VERIFIED" || got["free"] != 0.0 {
		t.Fatalf("unconfirmed = %v", got)
	}
	confirm(t, pool, id)
	for range 2 {
		got := c.call(http.MethodGet, billingAPI+"/credits", token, "", http.StatusOK)
		if got["available"] != true || got["reason"] != nil || got["free"] != 3.0 || got["next"] != "free" || got["unlimited"] != false {
			t.Fatalf("confirmed = %v", got)
		}
	}
	history := c.call(http.MethodGet, billingAPI+"/history", token, "", http.StatusOK)
	items, _ := history["items"].([]any)
	if len(items) != 1 || items[0].(map[string]any)["reason"] != "trial" || history["nextCursor"] != nil {
		t.Fatalf("history = %v", history)
	}

	// Deleting the account takes the credits and the history. What the AI cost stays.
	request := uuid.New()
	if _, err := pool.Exec(t.Context(), `INSERT INTO ai_requests (id, user_id, feature, kind, state, month, model, created_at)
		VALUES ($1, $2, 'chat', 'free', 'held', '2026-12-01', 'm', now())`, request, id); err != nil {
		t.Fatal(err)
	}
	c.call(http.MethodPost, authAPI+"/account/delete", token, `{"currentPassword":"old-password"}`, http.StatusNoContent)
	var credits, kept int
	if err := pool.QueryRow(t.Context(), `SELECT (SELECT count(*) FROM credit_accounts) + (SELECT count(*) FROM credit_entries),
		(SELECT count(*) FROM ai_requests WHERE id = $1 AND user_id IS NULL)`, request).Scan(&credits, &kept); err != nil {
		t.Fatal(err)
	}
	if credits != 0 || kept != 1 {
		t.Fatalf("%d credit rows left, %d requests kept", credits, kept)
	}

	// The same mailbox again gets nothing.
	token, id = signUp(t, c, "an@example.com")
	confirm(t, pool, id)
	if got := c.call(http.MethodGet, billingAPI+"/credits", token, "", http.StatusOK); got["reason"] != "CREDITS_EXHAUSTED" || got["free"] != 0.0 {
		t.Fatalf("second account = %v", got)
	}
}

func TestRouter_CreditsNeedAnAIKey(t *testing.T) {
	for _, tc := range []struct {
		gemini, openai string
		reason         any
	}{{"", "", "AI_NOT_CONFIGURED"}, {"", "owner-key", nil}} {
		t.Setenv("GEMINI_API_KEY", tc.gemini)
		t.Setenv("OPENAI_API_KEY", tc.openai)
		c, pool := newAPIClient(t)
		token, id := signUp(t, c, "an@example.com")
		confirm(t, pool, id)
		if got := c.call(http.MethodGet, billingAPI+"/credits", token, "", http.StatusOK); got["reason"] != tc.reason {
			t.Fatalf("keys %q %q = %v", tc.gemini, tc.openai, got)
		}
	}
}

func TestRouter_CreditsUnlimited(t *testing.T) {
	t.Setenv("GEMINI_API_KEY", "owner-key")
	t.Setenv("EZCV_AI_UNLIMITED", "true")
	c, _ := newAPIClient(t)
	guest, _ := c.call(http.MethodPost, authAPI+"/guest", "", "", http.StatusCreated)["accessToken"].(string)
	got := c.call(http.MethodGet, billingAPI+"/credits", guest, "", http.StatusOK)
	if got["available"] != true || got["unlimited"] != true || got["next"] != nil {
		t.Fatalf("guest = %v", got)
	}
}
