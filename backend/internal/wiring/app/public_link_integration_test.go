//go:build integration

package app

import (
	"log/slog"
	"maps"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
)

// Publishing needs a confirmed address, and a link with a former username
// points at the current one.
func TestRouter_PublicLinks(t *testing.T) {
	// The development log transport counts as email being on.
	t.Setenv("EMAIL_DRIVER", "")
	t.Setenv("EMAIL_FROM", "")
	pool := pgtest.New(t)
	cfg := testConfig(t, pool.Config().ConnString(), false)
	c := apiClient{t: t, router: newTestRouter(t, cfg, slog.New(slog.DiscardHandler), pool)}

	registered := c.call(http.MethodPost, authAPI+"/register", "",
		`{"name":"An Nguyen","email":"an@example.com","password":"old-password"}`, http.StatusCreated)
	token, _ := registered["accessToken"].(string)
	user, _ := registered["user"].(map[string]any)
	oldName, _ := user["username"].(string)

	doc := c.call(http.MethodPost, "/api/v1/documents", token, `{"title":"CV","slug":"cv"}`, http.StatusCreated)
	docPath := "/api/v1/documents/" + doc["id"].(string)
	c.call(http.MethodPost, "/api/v1/documents", token, `{"title":"Draft","slug":"draft"}`, http.StatusCreated)

	refused := c.call(http.MethodPatch, docPath, token, `{"isPublic":true}`, http.StatusForbidden)
	if refused["code"] != "EMAIL_NOT_VERIFIED" {
		t.Fatalf("publish = %v", refused)
	}
	if _, err := pool.Exec(t.Context(), `UPDATE users SET email_verified_at = now() WHERE username = $1`, oldName); err != nil {
		t.Fatalf("confirm: %v", err)
	}
	c.call(http.MethodPatch, docPath, token, `{"isPublic":true,"sharePassword":"open-sesame"}`, http.StatusOK)

	public := func(username, slug string, want int, header ...string) map[string]any {
		t.Helper()
		got := c.call(http.MethodGet, "/api/v1/public/"+username+"/"+slug, "", "", want, header...)
		delete(got, "traceId")
		return got
	}
	notFound := public("nobody", "cv", http.StatusNotFound)

	c.call(http.MethodPatch, authAPI+"/profile", token, `{"username":"an-renamed"}`, http.StatusOK)
	for _, header := range [][]string{nil, {"X-Share-Password", "open-sesame"}} {
		moved := public(oldName, "cv", http.StatusNotFound, header...)
		if moved["code"] != "USERNAME_CHANGED" || moved["username"] != "an-renamed" || len(moved) != 3 {
			t.Fatalf("former name = %v", moved)
		}
	}
	for _, link := range [][2]string{{oldName, "draft"}, {oldName, "unknown"}, {"an-renamed", "draft"}, {"an-renamed", "unknown"}} {
		if got := public(link[0], link[1], http.StatusNotFound); !maps.Equal(got, notFound) {
			t.Fatalf("%v = %v, want %v", link, got, notFound)
		}
	}
	if got := public("an-renamed", "cv", http.StatusForbidden); got["code"] != "PASSWORD_REQUIRED" {
		t.Fatalf("current name = %v", got)
	}

	// The old name taken back serves the document again.
	c.call(http.MethodPatch, authAPI+"/profile", token, `{"username":"`+oldName+`"}`, http.StatusOK)
	if got := public(oldName, "cv", http.StatusForbidden); got["code"] != "PASSWORD_REQUIRED" {
		t.Fatalf("name taken back = %v", got)
	}
	if got := public("an-renamed", "cv", http.StatusNotFound); got["username"] != oldName {
		t.Fatalf("released name = %v", got)
	}

	// Public-read limit: 60 a minute, former names included. Twice as many and one
	// more: when a new minute starts on the way, 60 may pass in each.
	var limited bool
	for range 121 {
		req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/api/v1/public/an-renamed/cv", nil)
		rec := httptest.NewRecorder()
		c.router.ServeHTTP(rec, req)
		if rec.Code == http.StatusTooManyRequests {
			limited = true
			break
		}
	}
	if !limited {
		t.Fatalf("former names are not limited")
	}
}
