package middleware

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// OriginGuard rejects state-changing requests that authenticate via cookies unless the
// request's Origin (or, failing that, Referer origin) is in allowed or is the request's
// own origin. Bearer-token requests and requests without auth cookies are not subject to
// CSRF and pass through.
//
// The same-origin rule covers hosts that cannot be listed in advance, such as generated
// preview URLs and www/apex pairs: the browser calls /api/v1 on the site's own host by
// design. The request's host is X-Forwarded-Host when trustProxyHeaders is set (behind
// Vercel the edge sets it) and the Host header otherwise; a cross-site browser request
// cannot choose either value.
func OriginGuard(allowed []string, trustProxyHeaders bool) func(http.Handler) http.Handler {
	set := make(map[string]struct{}, len(allowed))
	for _, o := range allowed {
		if n := normalizeOrigin(o); n != "" {
			set[n] = struct{}{}
		}
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if !isUnsafeMethod(r.Method) || hasBearer(r) || !hasAuthCookie(r) {
				next.ServeHTTP(w, r)
				return
			}
			origin := r.Header.Get("Origin")
			if origin == "" {
				origin = r.Header.Get("Referer")
			}
			normalized := normalizeOrigin(origin)
			if _, ok := set[normalized]; !ok && !isSameHost(normalized, requestHost(r, trustProxyHeaders)) {
				httpx.WriteError(w, r, errs.Forbidden("CSRF_FORBIDDEN", "Cross-origin request blocked", nil))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// requestHost is the lower-cased host the client addressed: the first
// X-Forwarded-Host entry when proxy headers are trusted, else the Host header.
func requestHost(r *http.Request, trustProxyHeaders bool) string {
	host := r.Host
	if trustProxyHeaders {
		if fwd := r.Header.Get("X-Forwarded-Host"); fwd != "" {
			host, _, _ = strings.Cut(fwd, ",")
		}
	}
	return strings.ToLower(strings.TrimSpace(host))
}

// isSameHost reports whether the normalized origin ("scheme://host[:port]") is
// served from host. Only http(s) origins count; an empty side never matches.
func isSameHost(normalizedOrigin, host string) bool {
	if normalizedOrigin == "" || host == "" {
		return false
	}
	u, err := url.Parse(normalizedOrigin)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") {
		return false
	}
	return u.Host == host
}

func isUnsafeMethod(m string) bool {
	switch m {
	case http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete:
		return true
	}
	return false
}

func hasBearer(r *http.Request) bool {
	return strings.HasPrefix(r.Header.Get("Authorization"), "Bearer ")
}

func hasAuthCookie(r *http.Request) bool {
	for _, name := range []string{"access_token", "refresh_token"} {
		if _, err := r.Cookie(name); err == nil {
			return true
		}
	}
	return false
}

// normalizeOrigin reduces a URL to lower-case "scheme://host[:port]"; "" if unparsable.
func normalizeOrigin(raw string) string {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Scheme == "" || u.Host == "" {
		return ""
	}
	return strings.ToLower(u.Scheme) + "://" + strings.ToLower(u.Host)
}
