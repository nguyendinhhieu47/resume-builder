package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func originGuardServer(allowed ...string) http.Handler {
	return OriginGuard(allowed)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
}

func cookieRequest(method string) *http.Request {
	req := httptest.NewRequestWithContext(context.Background(), method, "/api/v1/documents", nil)
	req.AddCookie(&http.Cookie{Name: "access_token", Value: "x"}) //nolint:gosec // request-side test cookie; Secure/HttpOnly are response attributes
	return req
}

func TestOriginGuard_CookiePostFromForeignOrigin403(t *testing.T) {
	req := cookieRequest(http.MethodPost)
	req.Header.Set("Origin", "https://evil.example")
	rec := httptest.NewRecorder()
	originGuardServer("https://ezcv.app").ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403, got %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), "CSRF_FORBIDDEN") {
		t.Fatalf("expected CSRF_FORBIDDEN code, got %s", rec.Body.String())
	}
}

func TestOriginGuard_CookiePostAllowedOrigin200(t *testing.T) {
	req := cookieRequest(http.MethodPost)
	req.Header.Set("Origin", "https://ezcv.app")
	rec := httptest.NewRecorder()
	originGuardServer("https://ezcv.app/").ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}

	// Falls back to the Referer's origin when Origin is absent.
	ref := cookieRequest(http.MethodDelete)
	ref.Header.Set("Referer", "https://ezcv.app/dashboard?x=1")
	rec = httptest.NewRecorder()
	originGuardServer("https://ezcv.app").ServeHTTP(rec, ref)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 via Referer, got %d", rec.Code)
	}
}

func TestOriginGuard_CookiePostNoOriginNoReferer403(t *testing.T) {
	rec := httptest.NewRecorder()
	originGuardServer("https://ezcv.app").ServeHTTP(rec, cookieRequest(http.MethodPatch))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403, got %d", rec.Code)
	}
}

func TestOriginGuard_BearerSkipsCheck(t *testing.T) {
	req := cookieRequest(http.MethodPost)
	req.Header.Set("Authorization", "Bearer abc")
	req.Header.Set("Origin", "https://evil.example")
	rec := httptest.NewRecorder()
	originGuardServer("https://ezcv.app").ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for bearer client, got %d", rec.Code)
	}
}

func TestOriginGuard_GETUnaffected(t *testing.T) {
	req := cookieRequest(http.MethodGet)
	req.Header.Set("Origin", "https://evil.example")
	rec := httptest.NewRecorder()
	originGuardServer("https://ezcv.app").ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
}

func TestOriginGuard_NoCookieSkipsCheck(t *testing.T) {
	req := httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/api/v1/auth/login", nil)
	req.Header.Set("Origin", "https://evil.example")
	rec := httptest.NewRecorder()
	originGuardServer("https://ezcv.app").ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 without auth cookies, got %d", rec.Code)
	}
}
