// Package auth carries the authenticated caller through context.Context so that
// modules can read it without depending on the HTTP middleware that sets it.
package auth

import (
	"context"
	"slices"
	"time"

	"github.com/google/uuid"
)

type ctxKey string

const (
	userIDKey    ctxKey = "auth_user_id"
	principalKey ctxKey = "auth_principal"
)

// Principal captures the authenticated caller (human JWT, agent PAT/pair token, or anonymous).
type Principal struct {
	UserID      uuid.UUID
	Role        string
	IsAnonymous bool
	AuthType    string // "jwt", "pat", "pair", "anonymous"
	TokenID     *uuid.UUID
	ClientName  string
	Scopes      []string
	DocumentID  *uuid.UUID
	// IssuedAt is when a JWT caller's token was issued, to the second; zero for
	// other callers.
	IssuedAt time.Time
}

var fullUserScopes = []string{
	"documents:read",
	"documents:write",
	"applications:read",
	"applications:write",
}

// FullUserScopes returns the scopes granted to a signed-in human session.
func FullUserScopes() []string {
	return slices.Clone(fullUserScopes)
}

// WithPrincipal stores p (and its user id, when set) in ctx.
func WithPrincipal(ctx context.Context, p Principal) context.Context {
	ctx = context.WithValue(ctx, principalKey, p)
	if p.UserID != uuid.Nil {
		ctx = context.WithValue(ctx, userIDKey, p.UserID)
	}
	return ctx
}

// PrincipalFromContext returns the principal stored by WithPrincipal.
func PrincipalFromContext(ctx context.Context) (Principal, bool) {
	p, ok := ctx.Value(principalKey).(Principal)
	return p, ok
}

// WithUserID stores uid in ctx and, when no principal is present yet, a full-scope user principal.
func WithUserID(ctx context.Context, uid uuid.UUID) context.Context {
	ctx = context.WithValue(ctx, userIDKey, uid)
	if _, ok := PrincipalFromContext(ctx); !ok && uid != uuid.Nil {
		ctx = context.WithValue(ctx, principalKey, Principal{
			UserID:   uid,
			Role:     "user",
			AuthType: "jwt",
			Scopes:   FullUserScopes(),
		})
	}
	return ctx
}

// UserIDFromContext returns the authenticated user id; ok is false when absent or nil.
func UserIDFromContext(ctx context.Context) (uuid.UUID, bool) {
	v, ok := ctx.Value(userIDKey).(uuid.UUID)
	return v, ok && v != uuid.Nil
}

// IsAnonymous reports whether the caller is a guest (anonymous) user.
func IsAnonymous(ctx context.Context) bool {
	p, ok := PrincipalFromContext(ctx)
	return ok && p.IsAnonymous
}

// HasScope reports whether the caller is a user holding scope.
func HasScope(ctx context.Context, scope string) bool {
	p, ok := PrincipalFromContext(ctx)
	if !ok || p.UserID == uuid.Nil {
		return false
	}
	return slices.Contains(p.Scopes, scope)
}

// ScopedDocumentID returns the document a pairing token is restricted to, if any.
func ScopedDocumentID(ctx context.Context) *uuid.UUID {
	p, ok := PrincipalFromContext(ctx)
	if !ok {
		return nil
	}
	return p.DocumentID
}
