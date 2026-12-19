package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func originGuardServer(allowed ...string) http.Handler {
	return originGuardServerTrust(false, allowed...)
}

func originGuardServerTrust(trustProxyHeaders bool, allowed ...string) http.Handler {
	return OriginGuard(allowed, trustProxyHeaders)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
}

// A preview deployment is served from a generated host that is not in
// ALLOWED_ORIGINS; the browser's same-origin requests must still pass.
func TestOriginGuard_SameHostAllowedWithoutListEntry(t *testing.T) {
	req := cookieRequest(http.MethodPost)
	req.Host = "ezcv-git-feature-team.vercel.app"
	req.Header.Set("Origin", "https://ezcv-git-feature-team.vercel.app")
	rec := httptest.NewRecorder()
	originGuardServer("https://ezcv.app").ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for a same-origin request, got %d", rec.Code)
	}

	ref := cookieRequest(http.MethodPatch)
	ref.Host = "EZCV-git-feature-team.vercel.app"
	ref.Header.Set("Referer", "https://ezcv-git-feature-team.vercel.app/builder?id=1")
	rec = httptest.NewRecorder()
	originGuardServer("https://ezcv.app").ServeHTTP(rec, ref)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for a same-origin Referer, got %d", rec.Code)
	}
}

func TestOriginGuard_CrossSiteOriginStillRejected(t *testing.T) {
	for _, origin := range []string{"https://evil.example", "https://ezcv-git-feature-team.vercel.app.evil.example", "null"} {
		req := cookieRequest(http.MethodPost)
		req.Host = "ezcv-git-feature-team.vercel.app"
		req.Header.Set("Origin", origin)
		rec := httptest.NewRecorder()
		originGuardServer("https://ezcv.app").ServeHTTP(rec, req)
		if rec.Code != http.StatusForbidden {
			t.Fatalf("Origin %q: expected 403, got %d", origin, rec.Code)
		}
	}
}

// Without TRUST_PROXY_HEADERS a client-supplied X-Forwarded-Host must not make
// a foreign Origin look same-origin.
func TestOriginGuard_ForwardedHostIgnoredWhenNotTrusted(t *testing.T) {
	req := cookieRequest(http.MethodPost)
	req.Host = "api.internal"
	req.Header.Set("X-Forwarded-Host", "evil.example")
	req.Header.Set("Origin", "https://evil.example")
	rec := httptest.NewRecorder()
	originGuardServerTrust(false, "https://ezcv.app").ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 when the forwarded host is not trusted, got %d", rec.Code)
	}
}

// Behind Vercel (TRUST_PROXY_HEADERS=true) the public host arrives in
// X-Forwarded-Host while Host may be an internal name.
func TestOriginGuard_TrustedForwardedHost(t *testing.T) {
	req := cookieRequest(http.MethodDelete)
	req.Host = "backend.internal"
	req.Header.Set("X-Forwarded-Host", "ezcv-git-feature-team.vercel.app, proxy.internal")
	req.Header.Set("Origin", "https://ezcv-git-feature-team.vercel.app")
	rec := httptest.NewRecorder()
	originGuardServerTrust(true, "https://ezcv.app").ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for the trusted forwarded host, got %d", rec.Code)
	}

	foreign := cookieRequest(http.MethodPost)
	foreign.Host = "backend.internal"
	foreign.Header.Set("X-Forwarded-Host", "ezcv-git-feature-team.vercel.app")
	foreign.Header.Set("Origin", "https://evil.example")
	rec = httptest.NewRecorder()
	originGuardServerTrust(true, "https://ezcv.app").ServeHTTP(rec, foreign)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for a foreign Origin behind the proxy, got %d", rec.Code)
	}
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
