package app

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

type challengeKey struct {
	user    uuid.UUID
	purpose domain.ChallengePurpose
}

type memChallengeRepo map[challengeKey]domain.Challenge

func (r memChallengeRepo) Start(_ context.Context, c domain.Challenge, cooldownBefore time.Time) (domain.Challenge, bool, error) {
	k := challengeKey{c.UserID, c.Purpose}
	if prev, ok := r[k]; ok && prev.SentAt.After(cooldownBefore) {
		return prev, false, nil
	}
	r[k] = c
	return domain.Challenge{}, true, nil
}

func (r memChallengeRepo) Get(_ context.Context, userID uuid.UUID, p domain.ChallengePurpose) (domain.Challenge, error) {
	c, ok := r[challengeKey{userID, p}]
	if !ok {
		return domain.Challenge{}, errs.NotFound("CHALLENGE_NOT_FOUND", "no challenge")
	}
	return c, nil
}

func (r memChallengeRepo) SpendAttempt(_ context.Context, userID uuid.UUID, p domain.ChallengePurpose, now time.Time) (domain.Challenge, error) {
	k := challengeKey{userID, p}
	c, ok := r[k]
	if !ok || c.ConsumedAt != nil || !c.ExpiresAt.After(now) || c.Attempts >= domain.MaxCodeAttempts {
		return domain.Challenge{}, errs.NotFound("CHALLENGE_NOT_FOUND", "no challenge")
	}
	c.Attempts++
	r[k] = c
	return c, nil
}

func (r memChallengeRepo) Consume(_ context.Context, userID uuid.UUID, p domain.ChallengePurpose, id uuid.UUID, now time.Time) (bool, error) {
	k := challengeKey{userID, p}
	c, ok := r[k]
	if !ok || c.ID != id || c.ConsumedAt != nil {
		return false, nil
	}
	c.ConsumedAt = &now
	r[k] = c
	return true, nil
}

func (r memChallengeRepo) Delete(_ context.Context, userID uuid.UUID, p domain.ChallengePurpose, id uuid.UUID) error {
	k := challengeKey{userID, p}
	if r[k].ID == id {
		delete(r, k)
	}
	return nil
}

func (r memChallengeRepo) DeletePurpose(_ context.Context, userID uuid.UUID, p domain.ChallengePurpose) error {
	delete(r, challengeKey{userID, p})
	return nil
}

func (r memChallengeRepo) DeleteExpired(context.Context, time.Time) (int64, error) { return 0, nil }

// seqCodes hands out 000001, 000002, ... so every code differs from the last.
type seqCodes struct{ n int }

func (s *seqCodes) Generate() (string, error) {
	s.n++
	return fmt.Sprintf("%06d", s.n), nil
}

func (s *seqCodes) Hash(id uuid.UUID, code string) string { return id.String() + ":" + code }

func (s *seqCodes) ResetProof(id uuid.UUID) []byte { return append(id[:], id[:]...) }

type sentCode struct {
	to, code, token, locale string
	purpose                 domain.ChallengePurpose
}

type fakeNotifier struct {
	disabled bool
	err      error
	sent     []sentCode
	notices  []sentNotice
}

type sentNotice struct {
	to, locale string
	kind       domain.NoticeKind
}

func (n *fakeNotifier) Enabled() bool { return !n.disabled }

func (n *fakeNotifier) SendCode(_ context.Context, m domain.CodeMail) error {
	if n.err != nil {
		return n.err
	}
	n.sent = append(n.sent, sentCode{to: m.To, code: m.Code, token: m.ResetToken, locale: m.Locale, purpose: m.Purpose})
	return nil
}

func (n *fakeNotifier) SendNotice(_ context.Context, to string, k domain.NoticeKind, locale string) error {
	if n.err != nil {
		return n.err
	}
	n.notices = append(n.notices, sentNotice{to: to, kind: k, locale: locale})
	return nil
}

type codeFixture struct {
	svc      *Service
	repo     memChallengeRepo
	notifier *fakeNotifier
	now      time.Time
	user     domain.User
}

func newCodeFixture() *codeFixture {
	f := &codeFixture{
		repo:     memChallengeRepo{},
		notifier: &fakeNotifier{},
		now:      time.Date(2026, 12, 25, 12, 0, 0, 0, time.UTC),
		user:     domain.User{ID: uuid.New()},
	}
	f.svc = NewService(Deps{UoW: uow.Noop{}}).WithEmail(f.repo, &seqCodes{}, f.notifier)
	f.svc.now = func() time.Time { return f.now }
	return f
}

func (f *codeFixture) send(p domain.ChallengePurpose) error {
	return f.svc.sendCode(context.Background(), f.user, p, "an@example.com", "vi")
}

func (f *codeFixture) lastCode() string { return f.notifier.sent[len(f.notifier.sent)-1].code }

func (f *codeFixture) check(p domain.ChallengePurpose, code string) (domain.Challenge, error) {
	return f.svc.checkCode(context.Background(), f.user.ID, p, code)
}

func wantCode(t *testing.T, err error, code string, meta map[string]any) {
	t.Helper()
	appErr, ok := errs.As(err)
	if !ok || appErr.Code != code {
		t.Fatalf("err = %v, want code %s", err, code)
	}
	for k, v := range meta {
		if appErr.Meta[k] != v {
			t.Fatalf("meta = %v, want %s: %v", appErr.Meta, k, v)
		}
	}
}

func mustSend(t *testing.T, f *codeFixture, p domain.ChallengePurpose) {
	t.Helper()
	if err := f.send(p); err != nil {
		t.Fatalf("send: %v", err)
	}
}

func TestSendCode_SendsAndTheCodeChecks(t *testing.T) {
	f := newCodeFixture()
	mustSend(t, f, domain.PurposeVerifyEmail)
	got := f.notifier.sent[0]
	if got.to != "an@example.com" || got.locale != "vi" || got.purpose != domain.PurposeVerifyEmail {
		t.Fatalf("sent = %+v", got)
	}
	c, err := f.check(domain.PurposeVerifyEmail, " "+got.code[:3]+" "+got.code[3:])
	if err != nil {
		t.Fatalf("check: %v", err)
	}
	if c.Email != "an@example.com" || c.UserID != f.user.ID || !c.ExpiresAt.Equal(f.now.Add(30*time.Minute)) {
		t.Fatalf("challenge = %+v", c)
	}
	if c.CodeHash == got.code {
		t.Fatal("the code must be stored hashed")
	}
}

func TestCheckCode_FiveWrongThenEvenTheRightOneIsRefused(t *testing.T) {
	f := newCodeFixture()
	mustSend(t, f, domain.PurposeVerifyEmail)
	for left := 4; left >= 0; left-- {
		_, err := f.check(domain.PurposeVerifyEmail, "999999")
		wantCode(t, err, "CODE_INVALID", map[string]any{"attemptsLeft": left})
	}
	_, err := f.check(domain.PurposeVerifyEmail, f.lastCode())
	wantCode(t, err, "CODE_ATTEMPTS_EXCEEDED", nil)
}

func TestCheckCode_RightOnTheFifthAttempt(t *testing.T) {
	f := newCodeFixture()
	mustSend(t, f, domain.PurposeVerifyEmail)
	for range 4 {
		_, err := f.check(domain.PurposeVerifyEmail, "999999")
		wantCode(t, err, "CODE_INVALID", nil)
	}
	if _, err := f.check(domain.PurposeVerifyEmail, f.lastCode()); err != nil {
		t.Fatalf("fifth attempt: %v", err)
	}
}

func TestCheckCode_MalformedInputSpendsNoAttempt(t *testing.T) {
	f := newCodeFixture()
	mustSend(t, f, domain.PurposeVerifyEmail)
	for range 10 {
		_, err := f.check(domain.PurposeVerifyEmail, "12a456")
		wantCode(t, err, "CODE_INVALID", map[string]any{"attemptsLeft": 5})
	}
	if _, err := f.check(domain.PurposeVerifyEmail, f.lastCode()); err != nil {
		t.Fatalf("check: %v", err)
	}
}

func TestCheckCode_ExpiresAtThirtyMinutes(t *testing.T) {
	f := newCodeFixture()
	start := f.now
	mustSend(t, f, domain.PurposeVerifyEmail)
	f.now = start.Add(30*time.Minute - time.Second)
	if _, err := f.check(domain.PurposeVerifyEmail, f.lastCode()); err != nil {
		t.Fatalf("at 29:59: %v", err)
	}
	f.now = start.Add(30 * time.Minute)
	for _, code := range []string{f.lastCode(), "bad"} {
		_, err := f.check(domain.PurposeVerifyEmail, code)
		wantCode(t, err, "CODE_EXPIRED", nil)
	}
}

func TestCheckCode_UsedOrNeverSentIsExpired(t *testing.T) {
	f := newCodeFixture()
	_, err := f.check(domain.PurposeVerifyEmail, "123456")
	wantCode(t, err, "CODE_EXPIRED", nil)

	mustSend(t, f, domain.PurposeVerifyEmail)
	c, err := f.check(domain.PurposeVerifyEmail, f.lastCode())
	if err != nil {
		t.Fatalf("check: %v", err)
	}
	if ok, err := f.repo.Consume(context.Background(), f.user.ID, domain.PurposeVerifyEmail, c.ID, f.now); !ok || err != nil {
		t.Fatalf("consume = %v, %v", ok, err)
	}
	_, err = f.check(domain.PurposeVerifyEmail, f.lastCode())
	wantCode(t, err, "CODE_EXPIRED", nil)
}

func TestCheckCode_OnePurposeDoesNotServeAnother(t *testing.T) {
	f := newCodeFixture()
	mustSend(t, f, domain.PurposeVerifyEmail)
	verify := f.lastCode()
	_, err := f.check(domain.PurposeResetPassword, verify)
	wantCode(t, err, "CODE_EXPIRED", nil)

	mustSend(t, f, domain.PurposeResetPassword)
	_, err = f.check(domain.PurposeResetPassword, verify)
	wantCode(t, err, "CODE_INVALID", nil)
}

func TestSendCode_CooldownThenTheOldCodeIsDead(t *testing.T) {
	f := newCodeFixture()
	start := f.now
	mustSend(t, f, domain.PurposeVerifyEmail)
	first := f.lastCode()

	f.now = start.Add(59 * time.Second)
	wantCode(t, f.send(domain.PurposeVerifyEmail), "CODE_COOLDOWN", map[string]any{"retryAfterSeconds": 1})
	if len(f.notifier.sent) != 1 {
		t.Fatalf("sent %d emails during the cooldown", len(f.notifier.sent))
	}

	f.now = start.Add(60 * time.Second)
	mustSend(t, f, domain.PurposeVerifyEmail)
	_, err := f.check(domain.PurposeVerifyEmail, first)
	wantCode(t, err, "CODE_INVALID", nil)
	if _, err := f.check(domain.PurposeVerifyEmail, f.lastCode()); err != nil {
		t.Fatalf("new code: %v", err)
	}
}

func TestSendCode_RetryAfterStaysWithinTheCooldownUnderClockSkew(t *testing.T) {
	f := newCodeFixture()
	mustSend(t, f, domain.PurposeVerifyEmail)
	f.now = f.now.Add(-10 * time.Second) // another instance, clock behind
	wantCode(t, f.send(domain.PurposeVerifyEmail), "CODE_COOLDOWN", map[string]any{"retryAfterSeconds": 60})
}

func TestSendCode_FailedSendCanBeRetriedAtOnce(t *testing.T) {
	f := newCodeFixture()
	f.notifier.err = errors.New("resend: unexpected status 500")
	wantCode(t, f.send(domain.PurposeVerifyEmail), "EMAIL_SEND_FAILED", nil)
	if len(f.repo) != 0 {
		t.Fatalf("the challenge must be deleted, got %+v", f.repo)
	}
	f.notifier.err = nil
	mustSend(t, f, domain.PurposeVerifyEmail)
}

func TestSendCode_WithoutEmailConfigured(t *testing.T) {
	f := newCodeFixture()
	f.notifier.disabled = true
	wantCode(t, f.send(domain.PurposeVerifyEmail), "EMAIL_NOT_CONFIGURED", nil)
	if len(f.repo) != 0 {
		t.Fatal("no challenge without email")
	}
	bare := NewService(Deps{UoW: uow.Noop{}})
	wantCode(t, bare.sendCode(context.Background(), f.user, domain.PurposeVerifyEmail, "an@example.com", "vi"), "EMAIL_NOT_CONFIGURED", nil)
}

// ctxRepo and ctxNotifier fail on a dead context, as Postgres and HTTP do.
type ctxRepo struct {
	memChallengeRepo
	deleteDeadline time.Duration // time left when Delete ran
}

func (r *ctxRepo) Start(ctx context.Context, c domain.Challenge, cooldownBefore time.Time) (domain.Challenge, bool, error) {
	if err := ctx.Err(); err != nil {
		return domain.Challenge{}, false, err
	}
	return r.memChallengeRepo.Start(ctx, c, cooldownBefore)
}

func (r *ctxRepo) Delete(ctx context.Context, userID uuid.UUID, p domain.ChallengePurpose, id uuid.UUID) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if deadline, ok := ctx.Deadline(); ok {
		r.deleteDeadline = time.Until(deadline)
	}
	return r.memChallengeRepo.Delete(ctx, userID, p, id)
}

type ctxNotifier struct {
	fakeNotifier
	during   func() // runs while the send is in flight
	timeLeft time.Duration
}

func (n *ctxNotifier) SendCode(ctx context.Context, m domain.CodeMail) error {
	if deadline, ok := ctx.Deadline(); ok {
		n.timeLeft = time.Until(deadline)
	}
	if n.during != nil {
		n.during()
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	return n.fakeNotifier.SendCode(ctx, m)
}

func TestSendCode_CancelledRequestStillSendsAndKeepsTheCooldown(t *testing.T) {
	for _, when := range []string{"before the call", "during the send"} {
		t.Run(when, func(t *testing.T) {
			f := newCodeFixture()
			repo, notifier := &ctxRepo{memChallengeRepo: f.repo}, &ctxNotifier{}
			f.svc.WithEmail(repo, &seqCodes{}, notifier)
			ctx, cancel := context.WithCancel(context.Background())
			defer cancel()
			if when == "before the call" {
				cancel()
			} else {
				notifier.during = cancel
			}

			if err := f.svc.sendCode(ctx, f.user, domain.PurposeVerifyEmail, "an@example.com", "vi"); err != nil {
				t.Fatalf("send: %v", err)
			}
			if len(notifier.sent) != 1 || len(f.repo) != 1 {
				t.Fatalf("sent %d, stored %d; want 1 and 1", len(notifier.sent), len(f.repo))
			}
			// Still bounded, a little above the transport's own 8 seconds.
			if notifier.timeLeft <= 8*time.Second || notifier.timeLeft > 15*time.Second {
				t.Fatalf("send deadline in %v", notifier.timeLeft)
			}
			wantCode(t, f.send(domain.PurposeVerifyEmail), "CODE_COOLDOWN", nil)
		})
	}
}

func TestSendCode_CleanupAfterAFailedSendOutlivesTheRequestAndHasADeadline(t *testing.T) {
	f := newCodeFixture()
	repo, notifier := &ctxRepo{memChallengeRepo: f.repo}, &ctxNotifier{}
	notifier.err = errors.New("resend: status 500")
	f.svc.WithEmail(repo, &seqCodes{}, notifier)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	notifier.during = cancel

	wantCode(t, f.svc.sendCode(ctx, f.user, domain.PurposeVerifyEmail, "an@example.com", "vi"), "EMAIL_SEND_FAILED", nil)
	if len(f.repo) != 0 {
		t.Fatal("the unsent code must be deleted")
	}
	if repo.deleteDeadline <= 0 || repo.deleteDeadline > 10*time.Second {
		t.Fatalf("delete deadline in %v", repo.deleteDeadline)
	}
}
