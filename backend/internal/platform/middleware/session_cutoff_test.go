package middleware

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

const cutoffSecret = "test-secret-with-at-least-32-characters-0001"

type agentAuthStub struct{ userID uuid.UUID }

func (s agentAuthStub) AuthenticateToken(context.Context, string) (AuthPrincipal, error) {
	return AuthPrincipal{UserID: s.userID, AuthType: "pat"}, nil
}

// tokenIssuedAt signs a session token with the given iat; zero omits the claim.
func tokenIssuedAt(t *testing.T, userID uuid.UUID, issuedAt time.Time) string {
	t.Helper()
	claims := jwtClaims{
		Role: "user",
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    JWTIssuer,
			Audience:  jwt.ClaimStrings{JWTAudience},
			Subject:   userID.String(),
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
	}
	if !issuedAt.IsZero() {
		claims.IssuedAt = jwt.NewNumericDate(issuedAt)
	}
	return signCustomTestToken(t, cutoffSecret, claims)
}

// serveBoth runs one bearer token through both auth middlewares.
func serveBoth(t *testing.T, token string, sessions SessionChecker, check func(t *testing.T, rec *httptest.ResponseRecorder)) {
	t.Helper()
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) })
	for name, handler := range map[string]http.Handler{
		"api": RequireAuthWithUserCheck(cutoffSecret, sessions)(next),
		"mcp": RequireAgentAuth(cutoffSecret, agentAuthStub{userID: uuid.New()}, sessions)(next),
	} {
		t.Run(name, func(t *testing.T) {
			req := httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/", nil)
			req.Header.Set("Authorization", "Bearer "+token)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			check(t, rec)
		})
	}
}

func wantStatus(status int, code string) func(t *testing.T, rec *httptest.ResponseRecorder) {
	return func(t *testing.T, rec *httptest.ResponseRecorder) {
		t.Helper()
		if rec.Code != status {
			t.Fatalf("status = %d, want %d (%s)", rec.Code, status, rec.Body)
		}
		if code == "" {
			return
		}
		var body map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || body["code"] != code {
			t.Fatalf("body = %s, want code %s", rec.Body, code)
		}
	}
}

func TestSessionCutoff(t *testing.T) {
	uid := uuid.New()
	cutoff := time.Now().Truncate(time.Second).Add(-time.Minute).Add(700 * time.Millisecond)
	rejected := wantStatus(http.StatusUnauthorized, "SESSION_INVALID")
	allowed := wantStatus(http.StatusOK, "")

	for _, tc := range []struct {
		name     string
		issuedAt time.Time
		state    SessionState
		want     func(*testing.T, *httptest.ResponseRecorder)
	}{
		{"issued before the cutoff", cutoff.Add(-time.Second), SessionState{Exists: true, ValidAfter: cutoff}, rejected},
		{"issued in the cutoff's second", cutoff.Truncate(time.Second), SessionState{Exists: true, ValidAfter: cutoff}, allowed},
		{"no cutoff", cutoff.Add(-time.Hour), SessionState{Exists: true}, allowed},
		{"no iat, no cutoff", time.Time{}, SessionState{Exists: true}, allowed},
		{"no iat, cutoff set", time.Time{}, SessionState{Exists: true, ValidAfter: cutoff}, rejected},
		{"missing user", time.Now(), SessionState{}, rejected},
	} {
		t.Run(tc.name, func(t *testing.T) {
			serveBoth(t, tokenIssuedAt(t, uid, tc.issuedAt), func(context.Context, uuid.UUID) (SessionState, error) {
				return tc.state, nil
			}, tc.want)
		})
	}

	t.Run("check failure is not a sign-out", func(t *testing.T) {
		serveBoth(t, tokenIssuedAt(t, uid, time.Now()), func(context.Context, uuid.UUID) (SessionState, error) {
			return SessionState{}, errors.New("db down")
		}, wantStatus(http.StatusInternalServerError, "AUTH_CHECK_FAILED"))
	})
}

func TestSessionCutoffLeavesAgentTokensAlone(t *testing.T) {
	sessions := func(context.Context, uuid.UUID) (SessionState, error) {
		t.Fatal("agent tokens must not consult the session check")
		return SessionState{}, nil
	}
	handler := RequireAgentAuth(cutoffSecret, agentAuthStub{userID: uuid.New()}, sessions)(
		http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) }))

	for _, token := range []string{"ezcv_pat_abc", "ezcv_pair_abc", ""} {
		req := httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/mcp", nil)
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("token %q: status = %d", token, rec.Code)
		}
	}
}
