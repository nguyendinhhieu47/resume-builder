package middleware

import (
	"context"
	"log/slog"
	"net"
	"net/http"
	"slices"
	"strings"
	"time"

	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const (
	JWTIssuer   = "ezcv-api"
	JWTAudience = "ezcv-web"
)

type ctxKey string

const (
	userIDKey    ctxKey = "auth_user_id"
	principalKey ctxKey = "auth_principal"
)

// AuthPrincipal captures the authenticated caller (human JWT, agent PAT/pair token, or anonymous).
type AuthPrincipal struct {
	UserID      uuid.UUID
	Role        string
	IsAnonymous bool
	AuthType    string // "jwt", "pat", "pair", "anonymous"
	TokenID     *uuid.UUID
	ClientName  string
	Scopes      []string
	DocumentID  *uuid.UUID
}

type AgentTokenAuthenticator interface {
	AuthenticateToken(ctx context.Context, rawToken string) (AuthPrincipal, error)
}

type jwtClaims struct {
	Role        string `json:"role,omitempty"`
	IsAnonymous bool   `json:"anon,omitempty"`
	jwt.RegisteredClaims
}

var fullUserScopes = []string{
	"documents:read",
	"documents:write",
	"applications:read",
	"applications:write",
}

func extractBearerOrCookie(r *http.Request) string {
	authHeader := r.Header.Get("Authorization")
	if strings.HasPrefix(authHeader, "Bearer ") {
		return strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))
	}
	if c, err := r.Cookie("access_token"); err == nil && c.Value != "" {
		return c.Value
	}
	return ""
}

func parseJWTPrincipal(tokenStr, secret string) (AuthPrincipal, bool) {
	if tokenStr == "" {
		return AuthPrincipal{}, false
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
		return AuthPrincipal{}, false
	}
	uid, err := uuid.Parse(claims.Subject)
	if err != nil || uid == uuid.Nil {
		return AuthPrincipal{}, false
	}
	role := claims.Role
	if role == "" {
		if claims.IsAnonymous {
			role = "guest"
		} else {
			role = "user"
		}
	}
	return AuthPrincipal{
		UserID:      uid,
		Role:        role,
		IsAnonymous: claims.IsAnonymous || role == "guest",
		AuthType:    "jwt",
		Scopes:      fullUserScopes,
	}, true
}

// UserExistsChecker verifies whether an authenticated JWT subject still exists in storage.
type UserExistsChecker func(ctx context.Context, userID uuid.UUID) (bool, error)

func RequireAuth(jwtSecret string) func(http.Handler) http.Handler {
	return RequireAuthWithUserCheck(jwtSecret, nil)
}

func RequireAuthWithUserCheck(jwtSecret string, exists UserExistsChecker) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			p, ok := parseJWTPrincipal(extractBearerOrCookie(r), jwtSecret)
			if !ok {
				httpx.WriteError(w, r, errs.Unauthorized("UNAUTHORIZED", "Authentication required"))
				return
			}
			if exists != nil {
				okUser, err := exists(r.Context(), p.UserID)
				if err != nil {
					httpx.WriteError(w, r, errs.Internal("AUTH_CHECK_FAILED", "Unable to verify session", err))
					return
				}
				if !okUser {
					httpx.WriteError(w, r, errs.Unauthorized("SESSION_INVALID", "Your session is no longer valid. Please sign in again."))
					return
				}
			}
			next.ServeHTTP(w, r.WithContext(WithPrincipal(r.Context(), p)))
		})
	}
}

// OptionalAuth attaches AuthPrincipal when a valid JWT is present and leaves unauthenticated requests untouched.
func OptionalAuth(jwtSecret string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if p, ok := parseJWTPrincipal(extractBearerOrCookie(r), jwtSecret); ok {
				r = r.WithContext(WithPrincipal(r.Context(), p))
			}
			next.ServeHTTP(w, r)
		})
	}
}

// RequireAgentAuth authenticates MCP requests via PAT/pair tokens, JWT, or marks unauthenticated callers as anonymous.
func RequireAgentAuth(jwtSecret string, authenticator AgentTokenAuthenticator) func(http.Handler) http.Handler {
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
				if err != nil {
					httpx.WriteError(w, r, errs.Unauthorized("UNAUTHORIZED", "Invalid, expired, or revoked agent token"))
					return
				}
				next.ServeHTTP(w, r.WithContext(WithPrincipal(r.Context(), p)))
				return
			}

			p, ok := parseJWTPrincipal(raw, jwtSecret)
			if !ok {
				httpx.WriteError(w, r, errs.Unauthorized("UNAUTHORIZED", "Invalid authentication token"))
				return
			}
			next.ServeHTTP(w, r.WithContext(WithPrincipal(r.Context(), p)))
		})
	}
}

func WithPrincipal(ctx context.Context, p AuthPrincipal) context.Context {
	ctx = context.WithValue(ctx, principalKey, p)
	if p.UserID != uuid.Nil {
		ctx = context.WithValue(ctx, userIDKey, p.UserID)
	}
	return ctx
}

func PrincipalFromContext(ctx context.Context) (AuthPrincipal, bool) {
	p, ok := ctx.Value(principalKey).(AuthPrincipal)
	return p, ok
}

func WithUserID(ctx context.Context, uid uuid.UUID) context.Context {
	ctx = context.WithValue(ctx, userIDKey, uid)
	if _, ok := PrincipalFromContext(ctx); !ok && uid != uuid.Nil {
		ctx = context.WithValue(ctx, principalKey, AuthPrincipal{
			UserID:   uid,
			Role:     "user",
			AuthType: "jwt",
			Scopes:   fullUserScopes,
		})
	}
	return ctx
}

func UserIDFromContext(ctx context.Context) (uuid.UUID, bool) {
	v, ok := ctx.Value(userIDKey).(uuid.UUID)
	return v, ok && v != uuid.Nil
}

func IsAnonymousFromContext(ctx context.Context) bool {
	p, ok := PrincipalFromContext(ctx)
	return ok && p.IsAnonymous
}

func HasScope(ctx context.Context, scope string) bool {
	p, ok := PrincipalFromContext(ctx)
	if !ok || p.UserID == uuid.Nil {
		return false
	}
	return slices.Contains(p.Scopes, scope)
}

func ScopedDocumentID(ctx context.Context) *uuid.UUID {
	p, ok := PrincipalFromContext(ctx)
	if !ok {
		return nil
	}
	return p.DocumentID
}

func CORS(origin string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Share-Password, Mcp-Session-Id")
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

// TrustedRealIP normalizes r.RemoteAddr, honoring forwarding headers only when trust is true.
func TrustedRealIP(trust bool) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if ip := ratelimit.ClientIPFromRequest(r, trust); ip != "" && ip != "unknown" {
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

func StructuredLogger(logger *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			ww := chimw.NewWrapResponseWriter(w, r.ProtoMajor)
			next.ServeHTTP(ww, r)
			logger.InfoContext(r.Context(), "http_request",
				"requestId", chimw.GetReqID(r.Context()),
				"method", r.Method,
				"path", r.URL.Path,
				"status", ww.Status(),
				"bytes", ww.BytesWritten(),
				"durationMs", time.Since(start).Milliseconds(),
			)
		})
	}
}
