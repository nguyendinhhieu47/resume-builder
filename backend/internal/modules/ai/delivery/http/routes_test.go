package httpdelivery

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
)

const testSecret = "test-secret-test-secret-test-secret"

func newTestRouter(assistLimit int) http.Handler {
	h := NewHandler(app.NewService(nil, app.ProviderDefaults{}))
	r := chi.NewRouter()
	r.Group(func(priv chi.Router) {
		priv.Use(middleware.RequireAuth(testSecret))
		priv.Mount("/ai", h.Routes(Limiters{
			Store:  ratelimit.NewMemoryStore(),
			Assist: ratelimit.Policy{Name: "ai_assist", Limit: assistLimit, Window: time.Minute},
			Chat:   ratelimit.Policy{Name: "ai_chat", Limit: 15, Window: time.Minute},
		}))
	})
	return r
}

func signToken(t *testing.T, userID uuid.UUID, guest bool) string {
	t.Helper()
	claims := struct {
		Role string `json:"role,omitempty"`
		Anon bool   `json:"anon,omitempty"`
		jwt.RegisteredClaims
	}{
		Anon: guest,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   userID.String(),
			Issuer:    middleware.JWTIssuer,
			Audience:  jwt.ClaimStrings{middleware.JWTAudience},
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
	}
	if guest {
		claims.Role = "guest"
	}
	s, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(testSecret))
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func postAssist(h http.Handler, token string) *httptest.ResponseRecorder {
	req := httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/ai/assist", strings.NewReader(`{"action":"improve","text":"x"}`))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestAIRoutes_RequireAuth(t *testing.T) {
	rec := postAssist(newTestRouter(5), "")
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}

func TestAIRoutes_GuestAllowed(t *testing.T) {
	rec := postAssist(newTestRouter(5), signToken(t, uuid.New(), true))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; body=%s", rec.Code, rec.Body.String())
	}
}

func TestAIRoutes_RateLimitedPerUser(t *testing.T) {
	h := newTestRouter(1)
	a := signToken(t, uuid.New(), false)
	b := signToken(t, uuid.New(), false)

	if rec := postAssist(h, a); rec.Code != http.StatusOK {
		t.Fatalf("A first = %d, want 200", rec.Code)
	}
	rec := postAssist(h, a)
	if rec.Code != http.StatusTooManyRequests || !strings.Contains(rec.Body.String(), "RATE_LIMITED") {
		t.Fatalf("A second = %d body=%s, want 429 RATE_LIMITED", rec.Code, rec.Body.String())
	}
	if rec := postAssist(h, b); rec.Code == http.StatusTooManyRequests {
		t.Fatalf("B first = 429, want not limited")
	}
}
