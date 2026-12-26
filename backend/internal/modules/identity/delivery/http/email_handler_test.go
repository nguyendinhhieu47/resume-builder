package httpdelivery

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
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

// challenges keeps the codes, so that a cooldown is real.
type challenges struct {
	domain.ChallengeRepository
	sent    map[domain.ChallengePurpose]domain.Challenge
	deleted int
}

func (c *challenges) Start(_ context.Context, ch domain.Challenge, cooldownBefore time.Time) (domain.Challenge, bool, error) {
	if prev, ok := c.sent[ch.Purpose]; ok && prev.SentAt.After(cooldownBefore) {
		return prev, false, nil
	}
	c.sent[ch.Purpose] = ch
	return domain.Challenge{}, true, nil
}

func (c *challenges) SpendAttempt(context.Context, uuid.UUID, domain.ChallengePurpose, time.Time) (domain.Challenge, error) {
	return domain.Challenge{}, errs.NotFound("CHALLENGE_NOT_FOUND", "no challenge")
}

func (c *challenges) Get(_ context.Context, _ uuid.UUID, p domain.ChallengePurpose) (domain.Challenge, error) {
	ch, ok := c.sent[p]
	if !ok {
		return domain.Challenge{}, errs.NotFound("CHALLENGE_NOT_FOUND", "no challenge")
	}
	return ch, nil
}

func (c *challenges) Delete(_ context.Context, _ uuid.UUID, p domain.ChallengePurpose, _ uuid.UUID) error {
	c.deleted++
	delete(c.sent, p)
	return nil
}

// countingStore records the hits of each policy.
type countingStore struct {
	ratelimit.Store
	hits map[string]int
}

func newCountingStore() countingStore {
	return countingStore{Store: ratelimit.NewMemoryStore(), hits: map[string]int{}}
}

func (s countingStore) Hit(ctx context.Context, key string, window time.Duration, now time.Time) (int, error) {
	name, _, _ := strings.Cut(key, ":")
	s.hits[name]++
	return s.Store.Hit(ctx, key, window, now)
}

type codes struct{}

func (codes) Generate() (string, error)     { return "123456", nil }
func (codes) Hash(uuid.UUID, string) string { return "h" }
func (codes) ResetProof(uuid.UUID) []byte   { return make([]byte, 32) }

type mailbox struct {
	codes               int
	off, hangs, refuses bool
}

func (m *mailbox) Enabled() bool { return !m.off }
func (m *mailbox) SendCode(ctx context.Context, _ domain.CodeMail) error {
	m.codes++
	if m.hangs {
		<-ctx.Done()
		return ctx.Err()
	}
	if m.refuses {
		return errors.New("resend: status 422")
	}
	return nil
}
func (*mailbox) SendNotice(context.Context, string, domain.NoticeKind, string) error { return nil }

type plainHasher struct{}

func (plainHasher) Hash(raw string) (string, error) { return raw, nil }
func (plainHasher) Compare(a, b string) bool        { return a == b }

func newEmailHandler(limiters RateLimiters) (*Handler, *mailbox) {
	h, mail, _ := newEmailStack(limiters)
	return h, mail
}

func newEmailStack(limiters RateLimiters) (*Handler, *mailbox, *challenges) {
	mail := &mailbox{}
	repo := &challenges{sent: map[domain.ChallengePurpose]domain.Challenge{}}
	svc := app.NewService(app.Deps{UoW: uow.Noop{}, Users: oneUser{}, Hasher: plainHasher{}}).WithEmail(repo, codes{}, mail)
	h := NewHandler(svc, secret, nil, limiters)
	h.forgotMin, h.resetMin = 0, 0
	return h, mail, repo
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

func TestReset_ReadsTheTokenOfALink(t *testing.T) {
	h, _ := newEmailHandler(RateLimiters{})
	rec := post(t.Context(), h, "/password/reset", `{"token":"nonsense","newPassword":"new-password"}`, "")
	if rec.Code != http.StatusUnprocessableEntity || !strings.Contains(rec.Body.String(), `"code":"RESET_LINK_INVALID"`) {
		t.Fatalf("reset = %d %s", rec.Code, rec.Body.String())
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
		{EmailResetAll: limit("email_reset_all", 1)},
	} {
		l.Store = ratelimit.NewMemoryStore()
		h, mail, repo := newEmailStack(l)
		for _, email := range []string{known.Email, " AN@Example.com "} {
			clear(repo.sent) // past the cooldown, so only the limit can stop it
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
		"ip":                        {EmailIP: limit("email_ip", 1)},
		"hour":                      {EmailVerifyHour: limit("email_verify_hour", 1)},
		"day":                       {EmailVerifyDay: limit("email_verify_day", 1)},
		"share of the daily budget": {EmailBudgetIP: limit("email_budget_ip", 1)},
	} {
		l.Store = ratelimit.NewMemoryStore()
		h, _, repo := newEmailStack(l)
		first := post(t.Context(), h, "/email/verification/send", `{"locale":"vi"}`, token)
		if first.Code != http.StatusNoContent {
			t.Fatalf("%s: first = %d %s", name, first.Code, first.Body.String())
		}
		clear(repo.sent) // past the cooldown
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

func allLimits(store ratelimit.Store) RateLimiters {
	return RateLimiters{
		Store:           store,
		EmailIP:         limit("email_ip", 10),
		EmailVerifyHour: limit("email_verify_hour", 5),
		EmailVerifyDay:  limit("email_verify_day", 10),
		EmailResetHour:  limit("email_reset_hour", 3),
		EmailResetDay:   limit("email_reset_day", 10),
		EmailResetAll:   limit("email_reset_all", 15),
		EmailBudgetIP:   limit("email_budget_ip", 20),
		EmailCodeIP:     limit("email_code_ip", 30),
	}
}

func TestVerificationSend_RefusedPressesCountNothing(t *testing.T) {
	store := newCountingStore()
	h, _ := newEmailHandler(allLimits(store))
	token := accessToken(t)
	for i := range 4 {
		rec := post(t.Context(), h, "/email/verification/send", `{}`, token)
		want := http.StatusTooManyRequests
		if i == 0 {
			want = http.StatusNoContent
		} else if !strings.Contains(rec.Body.String(), `"code":"CODE_COOLDOWN"`) {
			t.Fatalf("press %d = %s", i, rec.Body.String())
		}
		if rec.Code != want {
			t.Fatalf("press %d = %d", i, rec.Code)
		}
	}
	for _, name := range []string{"email_ip", "email_verify_hour", "email_verify_day"} {
		if store.hits[name] != 1 {
			t.Errorf("%s hits = %d, want 1", name, store.hits[name])
		}
	}
}

// The IP limit answers 429, so what counts against it must not depend on whether
// the address has an account.
func TestForgot_EveryPressCountsAgainstTheIP(t *testing.T) {
	for _, email := range []string{known.Email, "nobody@example.com"} {
		store := newCountingStore()
		h, _ := newEmailHandler(allLimits(store))
		for range 4 {
			rec := post(t.Context(), h, "/password/forgot", `{"email":"`+email+`"}`, "")
			if rec.Code != http.StatusAccepted || rec.Body.String() != "{}\n" {
				t.Fatalf("%s = %d %s", email, rec.Code, rec.Body.String())
			}
		}
		if store.hits["email_ip"] != 4 {
			t.Errorf("%s: email_ip hits = %d, want 4", email, store.hits["email_ip"])
		}
	}
}

// Presses while the code's cooldown runs leave the address's own limits alone.
func TestForgot_CooldownDoesNotUseTheAddressLimits(t *testing.T) {
	store := newCountingStore()
	h, mail := newEmailHandler(allLimits(store))
	for range 4 {
		post(t.Context(), h, "/password/forgot", `{"email":"`+known.Email+`"}`, "")
	}
	if store.hits["email_reset_hour"] != 1 || store.hits["email_reset_day"] != 1 || mail.codes != 1 {
		t.Fatalf("hits = %v, codes %d", store.hits, mail.codes)
	}
}

// A refused request leaves nothing behind for the address: it is refused again,
// and someone else's request for that address is not held up.
func TestForgot_OverTheIPLimitTouchesNothingForTheAddress(t *testing.T) {
	store := newCountingStore()
	limiters := allLimits(store)
	limiters.EmailIP = limit("email_ip", 1)
	h, mail := newEmailHandler(limiters)
	post(t.Context(), h, "/password/forgot", `{"email":"x@example.com"}`, "")

	body := `{"email":"` + known.Email + `"}`
	before := store.hits["email_reset_hour"]
	for i := range 2 {
		if rec := post(t.Context(), h, "/password/forgot", body, ""); rec.Code != http.StatusTooManyRequests {
			t.Fatalf("press %d over the limit = %d %s", i, rec.Code, rec.Body.String())
		}
	}
	if store.hits["email_reset_hour"] != before || mail.codes != 0 {
		t.Fatalf("hits = %v, codes %d", store.hits, mail.codes)
	}

	req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/password/forgot", strings.NewReader(body))
	req.RemoteAddr = "198.51.100.7:1234"
	rec := httptest.NewRecorder()
	h.Routes().ServeHTTP(rec, req)
	if rec.Code != http.StatusAccepted || mail.codes != 1 {
		t.Fatalf("from another address = %d, codes %d", rec.Code, mail.codes)
	}
}

func TestForgot_SendsAgainAfterARefusedSend(t *testing.T) {
	h, mail := newEmailHandler(allLimits(ratelimit.NewMemoryStore()))
	body := `{"email":"` + known.Email + `"}`
	mail.refuses = true
	post(t.Context(), h, "/password/forgot", body, "")
	mail.refuses = false
	post(t.Context(), h, "/password/forgot", body, "")
	if mail.codes != 2 {
		t.Fatalf("sends = %d, want 2", mail.codes)
	}
}

func TestEmailNotConfigured_IsAnsweredBeforeTheLimits(t *testing.T) {
	store := newCountingStore()
	h, mail := newEmailHandler(allLimits(store))
	mail.off = true
	token := accessToken(t)
	for path, body := range map[string]string{ //nolint:gosec // made-up request bodies, not credentials
		"/email/verification/send":    `{}`,
		"/email/verification/confirm": `{"code":"000000"}`,
		"/password/forgot":            `{"email":"an@example.com"}`,
		"/password/reset":             `{"email":"an@example.com","code":"000000","newPassword":"new-password"}`,
	} {
		rec := post(t.Context(), h, path, body, token)
		if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), `"code":"EMAIL_NOT_CONFIGURED"`) {
			t.Errorf("%s = %d %s", path, rec.Code, rec.Body.String())
		}
	}
	if len(store.hits) != 0 {
		t.Errorf("hits = %v, want none", store.hits)
	}
}

// A provider that never answers must not make a known address slower than an
// unknown one.
func TestForgot_SlowProviderStaysWithinTheMinimum(t *testing.T) {
	h, mail, repo := newEmailStack(RateLimiters{})
	h.forgotMin = forgotMinDuration
	mail.hangs = true
	start := time.Now()
	rec := post(t.Context(), h, "/password/forgot", `{"email":"`+known.Email+`"}`, "")
	took := time.Since(start)
	if took < forgotMinDuration || took > forgotMinDuration+400*time.Millisecond {
		t.Fatalf("took %v, want the minimum %v", took, forgotMinDuration)
	}
	if rec.Code != http.StatusAccepted || mail.codes != 1 || repo.deleted != 0 {
		t.Fatalf("status %d, sent %d, deleted %d", rec.Code, mail.codes, repo.deleted)
	}
}

// keyStore records the keys that would reach the rate_limit_counters table.
type keyStore struct{ keys *[]string }

func (s keyStore) Hit(_ context.Context, key string, _ time.Duration, _ time.Time) (int, error) {
	*s.keys = append(*s.keys, key)
	return 1, nil
}

func TestRateLimitKeys_HoldNoAddress(t *testing.T) {
	var keys []string
	limits := allLimits(newCountingStore())
	limits.Store = keyStore{&keys}
	limits.LoginEmail = limit("login_email", 5)
	h, _ := newEmailHandler(limits)
	press := func(address string) {
		post(t.Context(), h, "/login", `{"email":"`+address+`","password":"wrong-password"}`, "")
		post(t.Context(), h, "/password/forgot", `{"email":"`+address+`"}`, "")
	}
	press("nobody@example.com")
	first := slices.Clone(keys)
	seen := map[string]bool{}
	for _, key := range first {
		if strings.Contains(key, "nobody") || strings.Contains(key, "example") || strings.Contains(key, "@") {
			t.Errorf("key %q holds the address", key)
		}
		name, _, _ := strings.Cut(key, ":")
		seen[name] = true
	}
	for _, name := range []string{"login_email", "email_reset_hour", "email_reset_day", "email_reset_all"} {
		if !seen[name] {
			t.Errorf("no key for %s in %v", name, first)
		}
	}

	// One address, however it is typed, is one key; another address is another.
	keys = nil
	press(" NoBody@Example.com ")
	if !slices.Equal(keys, first) {
		t.Errorf("another spelling: %v, want %v", keys, first)
	}
	keys = nil
	press("somebody@example.com")
	if slices.Equal(keys, first) {
		t.Error("two addresses share their keys")
	}
	// A plain hash of an address is reversed by trying addresses.
	other := NewHandler(h.service, "another-secret-with-32-characters-00", nil)
	if h.emailKey("nobody@example.com") == other.emailKey("nobody@example.com") {
		t.Error("the key does not depend on the server's secret")
	}
}
