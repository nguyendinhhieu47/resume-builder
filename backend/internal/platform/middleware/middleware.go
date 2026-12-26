package middleware

import (
	"context"
	"log/slog"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/auth"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const (
	JWTIssuer   = "ezcv-api"
	JWTAudience = "ezcv-web"
)

// AuthPrincipal captures the authenticated caller; it lives in shared/auth so modules can read it.
type AuthPrincipal = auth.Principal

type AgentTokenAuthenticator interface {
	AuthenticateToken(ctx context.Context, rawToken string) (AuthPrincipal, error)
}

type jwtClaims struct {
	Role        string `json:"role,omitempty"`
	IsAnonymous bool   `json:"anon,omitempty"`
	jwt.RegisteredClaims
}

func extractBearer(r *http.Request) (string, bool) {
	raw, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	return strings.TrimSpace(raw), ok
}

func extractBearerOrCookie(r *http.Request) string {
	if raw, ok := extractBearer(r); ok {
		return raw
	}
	if c, err := r.Cookie("access_token"); err == nil && c.Value != "" {
		return c.Value
	}
	return ""
}

func parseJWTPrincipal(tokenStr, secret string) (AuthPrincipal, bool) {
	p, _, ok := parseJWT(tokenStr, secret)
	return p, ok
}

// parseJWT also returns the token's issue time, the zero time when it has no iat.
func parseJWT(tokenStr, secret string) (AuthPrincipal, time.Time, bool) {
	if tokenStr == "" {
		return AuthPrincipal{}, time.Time{}, false
	}
	var claims jwtClaims
	tok, err := jwt.ParseWithClaims(
		tokenStr,
		&claims,
		func(t *jwt.Token) (any, error) {
			return []byte(secret), nil
		},
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithIssuer(JWTIssuer),
		jwt.WithAudience(JWTAudience),
		jwt.WithExpirationRequired(),
	)
	if err != nil || !tok.Valid {
		return AuthPrincipal{}, time.Time{}, false
	}
	uid, err := uuid.Parse(claims.Subject)
	if err != nil || uid == uuid.Nil {
		return AuthPrincipal{}, time.Time{}, false
	}
	role := claims.Role
	if role == "" {
		if claims.IsAnonymous {
			role = "guest"
		} else {
			role = "user"
		}
	}
	var issuedAt time.Time
	if claims.IssuedAt != nil {
		issuedAt = claims.IssuedAt.Time
	}
	return AuthPrincipal{
		UserID:      uid,
		Role:        role,
		IsAnonymous: claims.IsAnonymous || role == "guest",
		AuthType:    "jwt",
		Scopes:      auth.FullUserScopes(),
		IssuedAt:    issuedAt,
	}, issuedAt, true
}

// SessionState is what storage knows about a JWT subject's sessions.
type SessionState struct {
	Exists bool
	// ValidAfter is the cutoff: access tokens issued earlier are refused. Zero means none.
	ValidAfter time.Time
}

// SessionChecker looks up the session state of an authenticated JWT subject.
type SessionChecker func(ctx context.Context, userID uuid.UUID) (SessionState, error)

// verifySession refuses a token whose user is gone or whose sessions were ended
// after it was issued. It writes the error response and returns false. A nil
// sessions accepts every token.
func verifySession(w http.ResponseWriter, r *http.Request, sessions SessionChecker, userID uuid.UUID, issuedAt time.Time) bool {
	if sessions == nil {
		return true
	}
	state, err := sessions(r.Context(), userID)
	if err != nil {
		httpx.WriteError(w, r, errs.Internal("AUTH_CHECK_FAILED", "Unable to verify session", err))
		return false
	}
	// iat has second precision, so the cutoff is compared at that precision too.
	if !state.Exists || issuedAt.Before(state.ValidAfter.Truncate(time.Second)) {
		httpx.WriteError(w, r, errs.Unauthorized("SESSION_INVALID", "Your session is no longer valid. Please sign in again."))
		return false
	}
	return true
}

func RequireAuth(jwtSecret string) func(http.Handler) http.Handler {
	return RequireAuthWithUserCheck(jwtSecret, nil)
}

func RequireAuthWithUserCheck(jwtSecret string, sessions SessionChecker) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			p, issuedAt, ok := parseJWT(extractBearerOrCookie(r), jwtSecret)
			if !ok {
				httpx.WriteError(w, r, errAuthenticationRequired())
				return
			}
			if !verifySession(w, r, sessions, p.UserID, issuedAt) {
				return
			}
			next.ServeHTTP(w, r.WithContext(WithPrincipal(r.Context(), p)))
		})
	}
}

// RequireBearer refuses a caller that sent no Authorization: Bearer header. The
// access cookie goes along with every request a page makes, so an endpoint that
// answers with a refresh token must not accept it alone. Put it before
// RequireAuth, which then checks the header and not the cookie.
func RequireBearer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, ok := extractBearer(r); !ok {
			httpx.WriteError(w, r, errAuthenticationRequired())
			return
		}
		next.ServeHTTP(w, r)
	})
}

func errAuthenticationRequired() error {
	return errs.Unauthorized("UNAUTHORIZED", "Authentication required")
}

// OptionalAuth attaches AuthPrincipal when the Authorization header holds a valid JWT and leaves other requests
// untouched. It ignores the cookie, for the reason given at RequireBearer: sign-in and registration answer with a session.
func OptionalAuth(jwtSecret string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			raw, _ := extractBearer(r)
			if p, ok := parseJWTPrincipal(raw, jwtSecret); ok {
				r = r.WithContext(WithPrincipal(r.Context(), p))
			}
			next.ServeHTTP(w, r)
		})
	}
}

// RequireAgentAuth authenticates MCP requests via PAT/pair tokens, JWT, or marks unauthenticated callers as anonymous.
// JWT callers pass the same session check as the API; agent tokens have their own revocation.
func RequireAgentAuth(jwtSecret string, authenticator AgentTokenAuthenticator, sessions SessionChecker) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			raw := extractBearerOrCookie(r)
			if raw == "" {
				p := AuthPrincipal{AuthType: "anonymous", Role: "anonymous"}
				next.ServeHTTP(w, r.WithContext(WithPrincipal(r.Context(), p)))
				return
			}

			if strings.HasPrefix(raw, "ezcv_pat_") || strings.HasPrefix(raw, "ezcv_pair_") {
				if authenticator == nil {
					httpx.WriteError(w, r, errs.Unauthorized("UNAUTHORIZED", "Agent token authentication is unavailable"))
					return
				}
				p, err := authenticator.AuthenticateToken(r.Context(), raw)
				if errs.IsKind(err, errs.KindUnauthorized) {
					httpx.WriteError(w, r, errs.Unauthorized("UNAUTHORIZED", "Invalid, expired, or revoked agent token"))
					return
				}
				if err != nil {
					httpx.WriteError(w, r, err)
					return
				}
				next.ServeHTTP(w, r.WithContext(WithPrincipal(r.Context(), p)))
				return
			}

			p, issuedAt, ok := parseJWT(raw, jwtSecret)
			if !ok {
				httpx.WriteError(w, r, errs.Unauthorized("UNAUTHORIZED", "Invalid authentication token"))
				return
			}
			if !verifySession(w, r, sessions, p.UserID, issuedAt) {
				return
			}
			next.ServeHTTP(w, r.WithContext(WithPrincipal(r.Context(), p)))
		})
	}
}

// The helpers below forward to shared/auth and are kept for delivery-layer callers.

func WithPrincipal(ctx context.Context, p AuthPrincipal) context.Context {
	return auth.WithPrincipal(ctx, p)
}

func PrincipalFromContext(ctx context.Context) (AuthPrincipal, bool) {
	return auth.PrincipalFromContext(ctx)
}

func WithUserID(ctx context.Context, uid uuid.UUID) context.Context {
	return auth.WithUserID(ctx, uid)
}

func UserIDFromContext(ctx context.Context) (uuid.UUID, bool) {
	return auth.UserIDFromContext(ctx)
}

func IsAnonymousFromContext(ctx context.Context) bool {
	return auth.IsAnonymous(ctx)
}

func HasScope(ctx context.Context, scope string) bool {
	return auth.HasScope(ctx, scope)
}

func ScopedDocumentID(ctx context.Context) *uuid.UUID {
	return auth.ScopedDocumentID(ctx)
}

func CORS(origin string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Share-Password, Mcp-Session-Id, Idempotency-Key")
			w.Header().Set("Access-Control-Expose-Headers", "Mcp-Session-Id")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// TrustedRealIP normalizes r.RemoteAddr, honoring forwarding headers only when trust is
// true. With trust, a client IP forwarded by the frontend and signed with forwardKey (see
// ratelimit.ForwardedClientIP) wins over X-Real-IP, which Vercel rewrites on the
// frontend-to-backend binding hop.
func TrustedRealIP(trust bool, forwardKey string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if ip := ratelimit.ClientIPFromRequestWithKey(r, trust, forwardKey); ip != "" && ip != "unknown" {
				r.RemoteAddr = net.JoinHostPort(ip, "0")
			}
			next.ServeHTTP(w, r)
		})
	}
}

// SecurityHeaders attaches strict baseline HTTP security headers on all API responses.
func SecurityHeaders(isProd bool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			h := w.Header()
			h.Set("X-Content-Type-Options", "nosniff")
			h.Set("X-Frame-Options", "DENY")
			h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
			h.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
			h.Set("Cross-Origin-Opener-Policy", "same-origin")
			h.Set("X-Permitted-Cross-Domain-Policies", "none")
			h.Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
			if isProd {
				h.Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
			}
			next.ServeHTTP(w, r)
		})
	}
}

// StructuredLogger logs successful requests at Debug and every failed request (status >= 400)
// as one "request failed" line: WARN for 4xx, ERROR for 5xx.
func StructuredLogger(logger *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			ww := chimw.NewWrapResponseWriter(w, r.ProtoMajor)
			next.ServeHTTP(ww, r)

			status := ww.Status()
			if status == 0 {
				status = http.StatusOK // handler wrote nothing; net/http sends 200
			}
			level, msg := slog.LevelDebug, "request completed"
			switch {
			case status >= http.StatusInternalServerError:
				level, msg = slog.LevelError, "request failed"
			case status >= http.StatusBadRequest:
				level, msg = slog.LevelWarn, "request failed"
			}
			if !logger.Enabled(r.Context(), level) {
				return
			}
			logger.Log(r.Context(), level, msg,
				"traceId", httpx.TraceID(r),
				"status", status,
				"method", r.Method,
				"route", routePattern(r),
				"durationMs", time.Since(start).Milliseconds(),
			)
		})
	}
}

// routePattern returns the matched chi route pattern (low cardinality), or the raw path when unmatched.
func routePattern(r *http.Request) string {
	if rctx := chi.RouteContext(r.Context()); rctx != nil {
		if p := rctx.RoutePattern(); p != "" {
			return p
		}
	}
	return r.URL.Path
}
