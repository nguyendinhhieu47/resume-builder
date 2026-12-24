package middleware

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

func signTestToken(t *testing.T, secret string, userID uuid.UUID) string {
	t.Helper()
	return signCustomTestToken(t, secret, jwtClaims{
		Role: "user",
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    JWTIssuer,
			Audience:  jwt.ClaimStrings{JWTAudience},
			Subject:   userID.String(),
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
	})
}

func signCustomTestToken(t *testing.T, secret string, claims jwtClaims) string {
	t.Helper()
	tok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := tok.SignedString([]byte(secret))
	if err != nil {
		t.Fatalf("sign token: %v", err)
	}
	return signed
}

func TestParseJWTPrincipalClaimsValidation(t *testing.T) {
	secret := "test-secret-with-at-least-32-characters-0001"
	uid := uuid.New()

	t.Run("accepts valid iss aud exp", func(t *testing.T) {
		tok := signTestToken(t, secret, uid)
		p, ok := parseJWTPrincipal(tok, secret)
		if !ok || p.UserID != uid {
			t.Fatalf("expected valid principal, ok=%v p=%+v", ok, p)
		}
	})

	t.Run("rejects wrong issuer", func(t *testing.T) {
		tok := signCustomTestToken(t, secret, jwtClaims{
			Role: "user",
			RegisteredClaims: jwt.RegisteredClaims{
				Issuer:    "other-issuer",
				Audience:  jwt.ClaimStrings{JWTAudience},
				Subject:   uid.String(),
				ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
			},
		})
		if _, ok := parseJWTPrincipal(tok, secret); ok {
			t.Fatal("expected token with wrong issuer to be rejected")
		}
	})

	t.Run("rejects wrong audience", func(t *testing.T) {
		tok := signCustomTestToken(t, secret, jwtClaims{
			Role: "user",
			RegisteredClaims: jwt.RegisteredClaims{
				Issuer:    JWTIssuer,
				Audience:  jwt.ClaimStrings{"other-aud"},
				Subject:   uid.String(),
				ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
			},
		})
		if _, ok := parseJWTPrincipal(tok, secret); ok {
			t.Fatal("expected token with wrong audience to be rejected")
		}
	})

	t.Run("rejects missing expiration", func(t *testing.T) {
		tok := signCustomTestToken(t, secret, jwtClaims{
			Role: "user",
			RegisteredClaims: jwt.RegisteredClaims{
				Issuer:   JWTIssuer,
				Audience: jwt.ClaimStrings{JWTAudience},
				Subject:  uid.String(),
			},
		})
		if _, ok := parseJWTPrincipal(tok, secret); ok {
			t.Fatal("expected token without exp to be rejected")
		}
	})
}

func TestRequireAuthWithUserCheck(t *testing.T) {
	secret := "test-secret-with-at-least-32-characters-0001"
	uid := uuid.New()
	token := signTestToken(t, secret, uid)

	t.Run("rejects stale user with 401 SESSION_INVALID", func(t *testing.T) {
		called := false
		handler := RequireAuthWithUserCheck(secret, func(context.Context, uuid.UUID) (SessionState, error) {
			return SessionState{}, nil
		})(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			called = true
			w.WriteHeader(http.StatusOK)
		}))

		req := httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/api/v1/documents", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)

		if called {
			t.Fatal("next handler must not execute for missing user")
		}
		if rec.Code != http.StatusUnauthorized {
			t.Fatalf("expected 401, got %d", rec.Code)
		}
		var body map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatalf("decode response: %v", err)
		}
		if body["code"] != "SESSION_INVALID" {
			t.Fatalf("expected SESSION_INVALID, got %v", body["code"])
		}
	})

	t.Run("allows existing user through", func(t *testing.T) {
		called := false
		handler := RequireAuthWithUserCheck(secret, func(_ context.Context, got uuid.UUID) (SessionState, error) {
			if got != uid {
				t.Fatalf("unexpected user ID %s", got)
			}
			return SessionState{Exists: true}, nil
		})(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			called = true
			w.WriteHeader(http.StatusOK)
		}))

		req := httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/api/v1/documents", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)

		if !called || rec.Code != http.StatusOK {
			t.Fatalf("expected handler 200, called=%v status=%d", called, rec.Code)
		}
	})
}
