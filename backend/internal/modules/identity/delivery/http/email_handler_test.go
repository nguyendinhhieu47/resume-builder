package httpdelivery

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

const secret = "test-secret-with-at-least-32-characters-0001"

var known = domain.User{ID: uuid.New(), Email: "an@example.com", PasswordHash: "x", Role: "user"}

// The fakes implement only what the email endpoints reach.
type oneUser struct{ domain.UserRepository }

func (oneUser) GetByEmail(_ context.Context, email string) (domain.User, error) {
	if email != known.Email {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "not found")
	}
	return known, nil
}

func (oneUser) GetByID(context.Context, uuid.UUID) (domain.User, error) { return known, nil }

type noChallenges struct{ domain.ChallengeRepository }

func (noChallenges) Start(context.Context, domain.Challenge, time.Time) (domain.Challenge, bool, error) {
	return domain.Challenge{}, true, nil
}

func (noChallenges) SpendAttempt(context.Context, uuid.UUID, domain.ChallengePurpose, time.Time) (domain.Challenge, error) {
	return domain.Challenge{}, errs.NotFound("CHALLENGE_NOT_FOUND", "no challenge")
}

func (noChallenges) Get(context.Context, uuid.UUID, domain.ChallengePurpose) (domain.Challenge, error) {
	return domain.Challenge{}, errs.NotFound("CHALLENGE_NOT_FOUND", "no challenge")
}

type codes struct{}

func (codes) Generate() (string, error)     { return "123456", nil }
func (codes) Hash(uuid.UUID, string) string { return "h" }

type mailbox struct{ codes int }

func (*mailbox) Enabled() bool { return true }
func (m *mailbox) SendCode(context.Context, string, domain.ChallengePurpose, string, string) error {
	m.codes++
	return nil
}
func (*mailbox) SendNotice(context.Context, string, domain.NoticeKind, string) error { return nil }

type plainHasher struct{}

func (plainHasher) Hash(raw string) (string, error) { return raw, nil }
func (plainHasher) Compare(a, b string) bool        { return a == b }

func newEmailHandler(limiters RateLimiters) (*Handler, *mailbox) {
	mail := &mailbox{}
	svc := app.NewService(uow.Noop{}, oneUser{}, nil, plainHasher{}, nil).WithEmail(noChallenges{}, codes{}, mail)
	h := NewHandler(svc, secret, nil, limiters)
	h.forgotMin, h.resetMin = 0, 0
	return h, mail
}

func post(ctx context.Context, h *Handler, path, body, token string) *httptest.ResponseRecorder {
	req := httptest.NewRequestWithContext(ctx, http.MethodPost, path, strings.NewReader(body))
	req.Header.Set("x-vercel-id", "trace-1")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	h.Routes().ServeHTTP(rec, req)
	return rec
}

func limit(name string, n int) ratelimit.Policy {
	return ratelimit.Policy{Name: name, Limit: n, Window: time.Hour}
}

func TestForgotAndReset_SameAnswerForEveryAddressAfterTheMinimum(t *testing.T) {
	const minimum = 80 * time.Millisecond
	h, mail := newEmailHandler(RateLimiters{})
	h.forgotMin, h.resetMin = minimum, minimum

	for _, tc := range []struct {
		path, body string
		status     int
		want       string
	}{
		{"/password/forgot", `{"email":"%s","locale":"vi"}`, http.StatusAccepted, "{}\n"},
		{"/password/reset", `{"email":"%s","code":"000000","newPassword":"new-password"}`, http.StatusUnprocessableEntity, `"code":"RESET_CODE_INVALID"`},
	} {
		var bodies []string
		for _, email := range []string{known.Email, "nobody@example.com"} {
			start := time.Now()
			rec := post(t.Context(), h, tc.path, strings.Replace(tc.body, "%s", email, 1), "")
			if took := time.Since(start); took < minimum {
				t.Errorf("%s %s took %v, want at least %v", tc.path, email, took, minimum)
			}
			if rec.Code != tc.status || !strings.Contains(rec.Body.String(), tc.want) {
				t.Errorf("%s %s = %d %s", tc.path, email, rec.Code, rec.Body.String())
			}
			bodies = append(bodies, rec.Body.String())
		}
		if bodies[0] != bodies[1] {
			t.Errorf("%s bodies differ: %q / %q", tc.path, bodies[0], bodies[1])
		}
	}
	if mail.codes != 1 {
		t.Errorf("codes sent = %d, want 1", mail.codes)
	}
}

func TestForgotAndReset_DefaultMinimums(t *testing.T) {
	h := NewHandler(nil, secret, nil)
	if h.forgotMin != 2500*time.Millisecond || h.resetMin != time.Second {
		t.Fatalf("minimums = %v and %v", h.forgotMin, h.resetMin)
	}
}

func TestForgot_WaitEndsWithTheRequest(t *testing.T) {
	h, _ := newEmailHandler(RateLimiters{})
	h.forgotMin = time.Hour
	ctx, cancel := context.WithTimeout(t.Context(), 50*time.Millisecond)
	defer cancel()
	start := time.Now()
	post(ctx, h, "/password/forgot", `{"email":"nobody@example.com"}`, "")
	if took := time.Since(start); took > 5*time.Second {
		t.Fatalf("took %v after the request ended", took)
	}
}

func TestForgot_AddressLimitStillAnswers202(t *testing.T) {
	for _, l := range []RateLimiters{
		{EmailResetHour: limit("email_reset_hour", 1)},
		{EmailResetDay: limit("email_reset_day", 1)},
	} {
		l.Store = ratelimit.NewMemoryStore()
		h, mail := newEmailHandler(l)
		for _, email := range []string{known.Email, " AN@Example.com "} {
			rec := post(t.Context(), h, "/password/forgot", `{"email":"`+email+`"}`, "")
			if rec.Code != http.StatusAccepted || rec.Body.String() != "{}\n" {
				t.Fatalf("%q = %d %s", email, rec.Code, rec.Body.String())
			}
		}
		if mail.codes != 1 {
			t.Fatalf("codes sent = %d, want 1", mail.codes)
		}
	}
}

func TestForgot_IPLimitIs429ForEveryAddress(t *testing.T) {
	h, _ := newEmailHandler(RateLimiters{Store: ratelimit.NewMemoryStore(), EmailIP: limit("email_ip", 1)})
	post(t.Context(), h, "/password/forgot", `{"email":"x@example.com"}`, "")
	for _, email := range []string{known.Email, "nobody@example.com"} {
		rec := post(t.Context(), h, "/password/forgot", `{"email":"`+email+`"}`, "")
		if rec.Code != http.StatusTooManyRequests || !strings.Contains(rec.Body.String(), `"code":"EMAIL_LIMIT"`) {
			t.Fatalf("%s = %d %s", email, rec.Code, rec.Body.String())
		}
	}
}

func TestVerificationSend_Limits(t *testing.T) {
	token := accessToken(t)
	for name, l := range map[string]RateLimiters{
		"ip":   {EmailIP: limit("email_ip", 1)},
		"hour": {EmailVerifyHour: limit("email_verify_hour", 1)},
		"day":  {EmailVerifyDay: limit("email_verify_day", 1)},
	} {
		l.Store = ratelimit.NewMemoryStore()
		h, _ := newEmailHandler(l)
		first := post(t.Context(), h, "/email/verification/send", `{"locale":"vi"}`, token)
		if first.Code != http.StatusNoContent {
			t.Fatalf("%s: first = %d %s", name, first.Code, first.Body.String())
		}
		second := post(t.Context(), h, "/email/verification/send", `{"locale":"vi"}`, token)
		if second.Code != http.StatusTooManyRequests || !strings.Contains(second.Body.String(), `"code":"EMAIL_LIMIT"`) {
			t.Fatalf("%s: second = %d %s", name, second.Code, second.Body.String())
		}
	}
}

func TestCodeChecks_ShareAnIPLimit(t *testing.T) {
	h, _ := newEmailHandler(RateLimiters{Store: ratelimit.NewMemoryStore(), EmailCodeIP: limit("email_code_ip", 1)})
	post(t.Context(), h, "/email/verification/confirm", `{"code":"000000"}`, accessToken(t))
	rec := post(t.Context(), h, "/password/reset", `{"email":"an@example.com","code":"000000","newPassword":"new-password"}`, "")
	if rec.Code != http.StatusTooManyRequests || !strings.Contains(rec.Body.String(), `"code":"RATE_LIMITED"`) {
		t.Fatalf("reset after the limit = %d %s", rec.Code, rec.Body.String())
	}
}

func TestVerification_RequiresSignIn(t *testing.T) {
	h, _ := newEmailHandler(RateLimiters{})
	for _, path := range []string{"/email/verification/send", "/email/verification/confirm"} {
		if rec := post(t.Context(), h, path, `{}`, ""); rec.Code != http.StatusUnauthorized {
			t.Fatalf("%s = %d", path, rec.Code)
		}
	}
}

func accessToken(t *testing.T) string {
	t.Helper()
	now := time.Now()
	token, err := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.RegisteredClaims{
		Issuer: middleware.JWTIssuer, Audience: jwt.ClaimStrings{middleware.JWTAudience},
		Subject: known.ID.String(), IssuedAt: jwt.NewNumericDate(now), ExpiresAt: jwt.NewNumericDate(now.Add(time.Minute)),
	}).SignedString([]byte(secret))
	if err != nil {
		t.Fatal(err)
	}
	return token
}
