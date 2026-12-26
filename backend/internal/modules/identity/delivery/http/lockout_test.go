package httpdelivery

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

func postFrom(t *testing.T, h *Handler, ip, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, path, strings.NewReader(body))
	req.RemoteAddr = ip + ":1234"
	rec := httptest.NewRecorder()
	h.Routes().ServeHTTP(rec, req)
	return rec
}

// Pressing "forgot password" for someone else must not use up their emails.
func TestForgot_OneCallerDoesNotUseUpSomeonesResets(t *testing.T) {
	h, mail, repo := newEmailStack(allLimits(ratelimit.NewMemoryStore()))
	body := `{"email":"` + known.Email + `"}`
	for range 9 {
		clear(repo.sent) // past the cooldown
		postFrom(t, h, "198.51.100.7", "/password/forgot", body)
	}
	if mail.codes != 3 {
		t.Fatalf("codes for one caller = %d, want its 3 an hour", mail.codes)
	}
	clear(repo.sent)
	postFrom(t, h, "203.0.113.9", "/password/forgot", body)
	if mail.codes != 4 {
		t.Error("the owner of the address gets no code")
	}
}

type logoutTokens struct {
	domain.RefreshTokenRepository
	byUser, byToken []string
}

func (l *logoutTokens) RevokeAllByUser(_ context.Context, id uuid.UUID) error {
	l.byUser = append(l.byUser, id.String())
	return nil
}

func (l *logoutTokens) RevokeAllByToken(_ context.Context, hash string) (bool, error) {
	l.byToken = append(l.byToken, hash)
	return hash == "h:live", nil
}

type hashOnly struct{ domain.TokenIssuer }

func (hashOnly) HashRefreshToken(raw string) string { return "h:" + raw }

func TestLogout_NeedsNoLiveAccessToken(t *testing.T) {
	for name, tc := range map[string]struct {
		body, token     string
		status          int
		byUser, byToken int
	}{
		"refresh token only":       {`{"refreshToken":"live"}`, "", http.StatusOK, 0, 1},
		"beside an expired access": {`{"refreshToken":"live"}`, "expired", http.StatusOK, 0, 1},
		"session already over":     {`{"refreshToken":"gone"}`, "", http.StatusOK, 0, 1},
		"access token only":        {``, accessToken(t), http.StatusOK, 1, 0},
		"nothing":                  {``, "", http.StatusUnauthorized, 0, 0},
		"blank refresh token":      {`{"refreshToken":" "}`, "", http.StatusUnauthorized, 0, 0},
	} {
		t.Run(name, func(t *testing.T) {
			tokens := &logoutTokens{}
			h := NewHandler(app.NewService(app.Deps{UoW: uow.Noop{}, Users: oneUser{}, Tokens: tokens, Hasher: plainHasher{}, Issuer: hashOnly{}}), secret, nil)
			rec := post(t.Context(), h, "/logout", tc.body, tc.token)
			if rec.Code != tc.status || len(tokens.byUser) != tc.byUser || len(tokens.byToken) != tc.byToken {
				t.Errorf("%d %s, by user %v, by token %v", rec.Code, rec.Body.String(), tokens.byUser, tokens.byToken)
			}
		})
	}
}
