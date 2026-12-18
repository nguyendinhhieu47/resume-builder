package middleware

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// OriginGuard rejects state-changing requests that authenticate via cookies unless the
// request's Origin (or, failing that, Referer origin) is in allowed. Bearer-token requests
// and requests without auth cookies are not subject to CSRF and pass through.
func OriginGuard(allowed []string) func(http.Handler) http.Handler {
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
			if _, ok := set[normalizeOrigin(origin)]; !ok {
				httpx.WriteError(w, r, errs.Forbidden("CSRF_FORBIDDEN", "Cross-origin request blocked", nil))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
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
