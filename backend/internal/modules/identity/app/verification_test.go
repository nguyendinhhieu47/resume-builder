package app

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
)

// stubRevoker records whose agent tokens were revoked.
type stubRevoker struct {
	revoked []uuid.UUID
	err     error
}

func (r *stubRevoker) RevokeAllByUser(_ context.Context, userID uuid.UUID) error {
	if r.err != nil {
		return r.err
	}
	r.revoked = append(r.revoked, userID)
	return nil
}

type accountFixture struct {
	svc      *Service
	users    *memUserRepo
	tokens   *memTokenRepo
	uow      *recordingUoW
	repo     memChallengeRepo
	notifier *fakeNotifier
	agents   *stubRevoker
	now      time.Time
}

func newAccountFixture() *accountFixture {
	f := &accountFixture{
		users:    newMemUserRepo(),
		tokens:   &memTokenRepo{tokens: make(map[string]uuid.UUID)},
		uow:      &recordingUoW{},
		repo:     memChallengeRepo{},
		notifier: &fakeNotifier{},
		agents:   &stubRevoker{},
		now:      time.Now().UTC(),
	}
	f.svc = NewService(Deps{UoW: f.uow, Users: f.users, Tokens: f.tokens, Hasher: stubHasher{}, Issuer: &stubIssuer{}, Usernames: freeNames{}, GuestData: noGuestWork{}}).
		WithEmail(f.repo, &seqCodes{}, f.notifier)
	f.svc.agents = f.agents
	f.svc.now = func() time.Time { return f.now }
	return f
}

func (f *accountFixture) register(t *testing.T) AuthSession {
	t.Helper()
	s, err := f.svc.Register(context.Background(), RegisterCommand{
		Name: "An Nguyen", Email: "An@Example.com", Password: "old-password", Locale: "vi",
	})
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	return s
}

func (f *accountFixture) lastCode() string { return f.notifier.sent[len(f.notifier.sent)-1].code }

func TestRegister_SendsOneConfirmCode(t *testing.T) {
	f := newAccountFixture()
	s := f.register(t)
	if !s.VerificationSent {
		t.Fatal("VerificationSent = false, want true")
	}
	want := sentCode{to: "an@example.com", code: "000001", locale: "vi", purpose: domain.PurposeVerifyEmail}
	if len(f.notifier.sent) != 1 || f.notifier.sent[0] != want {
		t.Fatalf("sent = %+v, want one %+v", f.notifier.sent, want)
	}
	if s.User.EmailVerifiedAt != nil {
		t.Fatal("a new account must start unconfirmed")
	}
}

func TestRegister_SucceedsWhenTheCodeCannotBeSent(t *testing.T) {
	for name, breakMail := range map[string]func(*fakeNotifier){
		"send fails": func(n *fakeNotifier) { n.err = errors.New("resend down") },
		"email off":  func(n *fakeNotifier) { n.disabled = true },
	} {
		t.Run(name, func(t *testing.T) {
			f := newAccountFixture()
			breakMail(f.notifier)
			s := f.register(t)
			if s.VerificationSent || s.RefreshToken == "" {
				t.Fatalf("session = %+v, want one without a sent code", s)
			}
		})
	}
}

func TestSendVerification(t *testing.T) {
	ctx := context.Background()
	f := newAccountFixture()
	s := f.register(t)
	wantCode(t, f.svc.SendVerification(ctx, s.User.ID, "ja"), "CODE_COOLDOWN", nil)
	f.now = f.now.Add(domain.CodeCooldown)
	if err := f.svc.SendVerification(ctx, s.User.ID, "ja"); err != nil {
		t.Fatalf("send again: %v", err)
	}
	if got := f.notifier.sent[1]; got.locale != "ja" || got.to != "an@example.com" {
		t.Fatalf("sent = %+v", got)
	}

	guest, _ := f.svc.StartGuest(ctx)
	wantCode(t, f.svc.SendVerification(ctx, guest.User.ID, "vi"), "REGISTRATION_REQUIRED", nil)
	_, err := f.svc.ConfirmEmail(ctx, guest.User.ID, "000001")
	wantCode(t, err, "REGISTRATION_REQUIRED", nil)

	f.notifier.disabled = true
	wantCode(t, f.svc.SendVerification(ctx, s.User.ID, "vi"), "EMAIL_NOT_CONFIGURED", nil)
	_, err = f.svc.ConfirmEmail(ctx, s.User.ID, "000002")
	wantCode(t, err, "EMAIL_NOT_CONFIGURED", nil)
}

func TestConfirmEmail_OnceThenAlreadyVerified(t *testing.T) {
	ctx := context.Background()
	f := newAccountFixture()
	s := f.register(t)

	_, err := f.svc.ConfirmEmail(ctx, s.User.ID, "999999")
	wantCode(t, err, "CODE_INVALID", map[string]any{"attemptsLeft": 4})
	if f.uow.rollbacks != 0 {
		t.Fatal("a wrong code must commit, or the spent attempt is lost")
	}

	user, err := f.svc.ConfirmEmail(ctx, s.User.ID, " 000 001 ")
	if err != nil {
		t.Fatalf("confirm: %v", err)
	}
	if user.EmailVerifiedAt == nil || !user.EmailVerifiedAt.Equal(f.now) {
		t.Fatalf("EmailVerifiedAt = %v, want %v", user.EmailVerifiedAt, f.now)
	}
	first := f.now
	f.now = f.now.Add(time.Minute)
	_, err = f.svc.ConfirmEmail(ctx, s.User.ID, "000001")
	wantCode(t, err, "EMAIL_ALREADY_VERIFIED", nil)
	wantCode(t, f.svc.SendVerification(ctx, s.User.ID, "vi"), "EMAIL_ALREADY_VERIFIED", nil)
	if got := f.users.byID[s.User.ID].EmailVerifiedAt; !got.Equal(first) {
		t.Fatalf("EmailVerifiedAt moved to %v", got)
	}
}

// beatenRepo lets another request finish between this one's check and its Consume.
type beatenRepo struct {
	memChallengeRepo
	first func()
}

func (r beatenRepo) Consume(context.Context, uuid.UUID, domain.ChallengePurpose, uuid.UUID, time.Time) (bool, error) {
	r.first()
	return false, nil
}

func TestConfirmEmail_BeatenByAParallelRequest(t *testing.T) {
	ctx := context.Background()
	f := newAccountFixture()
	s := f.register(t)
	f.svc.challenges = beatenRepo{memChallengeRepo: f.repo, first: func() {
		_, _ = f.users.MarkEmailVerified(ctx, s.User.ID, s.User.Email, f.now)
	}}
	_, err := f.svc.ConfirmEmail(ctx, s.User.ID, "000001")
	wantCode(t, err, "EMAIL_ALREADY_VERIFIED", nil)
}

func TestConfirmEmail_CodeReplacedMidway(t *testing.T) {
	f := newAccountFixture()
	s := f.register(t)
	f.svc.challenges = beatenRepo{memChallengeRepo: f.repo, first: func() {}}
	_, err := f.svc.ConfirmEmail(context.Background(), s.User.ID, "000001")
	wantCode(t, err, "CODE_EXPIRED", nil)
	if f.users.byID[s.User.ID].EmailVerifiedAt != nil {
		t.Fatal("a code that was not consumed must confirm nothing")
	}
}

func TestEmailConfirmationRequired(t *testing.T) {
	ctx := context.Background()
	f := newAccountFixture()
	s := f.register(t)
	guest, _ := f.svc.StartGuest(ctx)
	required := func(id uuid.UUID) bool {
		t.Helper()
		got, err := f.svc.EmailConfirmationRequired(ctx, id)
		if err != nil {
			t.Fatal(err)
		}
		return got
	}
	if !required(s.User.ID) || required(guest.User.ID) {
		t.Fatal("want true for an unconfirmed account and false for a guest")
	}
	f.notifier.disabled = true
	if required(s.User.ID) {
		t.Fatal("want false without email")
	}
	f.notifier.disabled = false
	if _, err := f.svc.ConfirmEmail(ctx, s.User.ID, "000001"); err != nil {
		t.Fatal(err)
	}
	if required(s.User.ID) {
		t.Fatal("want false once confirmed")
	}
}

func TestEmailRequests(t *testing.T) {
	ctx := context.Background()
	f := newAccountFixture()
	s := f.register(t)
	get := func() EmailRequests {
		t.Helper()
		got, err := f.svc.EmailRequests(ctx, f.users.byID[s.User.ID])
		if err != nil {
			t.Fatal(err)
		}
		return got
	}
	confirmFrom := f.now.Add(domain.CodeCooldown)
	if got := get(); got != (EmailRequests{ResendAvailableAt: confirmFrom}) {
		t.Fatalf("after register: %+v", got)
	}

	f.now = f.now.Add(10 * time.Second)
	if err := f.svc.sendCode(ctx, s.User, domain.PurposeChangeEmail, "new@example.com", "vi"); err != nil {
		t.Fatal(err)
	}
	change := EmailRequests{PendingEmail: "new@example.com", PendingEmailResendAvailableAt: f.now.Add(domain.CodeCooldown)}
	both := change
	both.ResendAvailableAt = confirmFrom
	if got := get(); got != both {
		t.Fatalf("with a change pending: %+v, want %+v", got, both)
	}

	// The confirm code expires 10 seconds before the change code.
	f.now = f.now.Add(domain.CodeTTL - 5*time.Second)
	if got := get(); got != change {
		t.Fatalf("with only the change code live: %+v, want %+v", got, change)
	}

	f.now = f.now.Add(5 * time.Second)
	if got := get(); got != (EmailRequests{}) {
		t.Fatalf("after expiry: %+v", got)
	}
}

func TestRegister_PasswordRuleMatchesReset(t *testing.T) {
	for password, code := range map[string]string{
		"ééééééé":               "VALIDATION_ERROR", // 7 characters, 14 bytes
		strings.Repeat("é", 37): "PASSWORD_TOO_LONG",
	} {
		_, err := newAccountFixture().svc.Register(context.Background(), RegisterCommand{
			Name: "An Nguyen", Email: "an@example.com", Password: password,
		})
		wantCode(t, err, code, nil)
	}
}

// Both guest flows revoke the guest's tokens before they lock its user row, the
// order a refresh uses; the reverse can deadlock with it.
func TestGuestFlows_RevokeBeforeLockingTheGuest(t *testing.T) {
	ctx := context.Background()
	for name, run := range map[string]func(*Service, uuid.UUID) error{
		"upgrade": func(s *Service, guest uuid.UUID) error {
			_, err := s.Register(ctx, RegisterCommand{Name: "Guest Up", Email: "up@example.com", Password: "old-password", CurrentUserID: &guest})
			return err
		},
		"merge": func(s *Service, guest uuid.UUID) error {
			_, err := s.Login(ctx, LoginCommand{Email: "an@example.com", Password: "old-password", CurrentUserID: &guest, MergeGuest: true})
			return err
		},
	} {
		t.Run(name, func(t *testing.T) {
			f := newAccountFixture()
			f.register(t)
			guest, _ := f.svc.StartGuest(ctx)
			var order []string
			f.svc.users = lockRecorder{memUserRepo: f.users, id: guest.User.ID, order: &order}
			f.svc.tokens = revokeRecorder{memTokenRepo: f.tokens, id: guest.User.ID, order: &order}
			if err := run(f.svc, guest.User.ID); err != nil {
				t.Fatal(err)
			}
			if len(order) < 2 || order[0] != "revoke" || order[1] != "lock" {
				t.Fatalf("order = %v, want revoke before lock", order)
			}
		})
	}
}

// A registered caller's session must survive creating another account.
func TestRegister_DoesNotRevokeARegisteredCaller(t *testing.T) {
	f := newAccountFixture()
	s := f.register(t)
	if _, err := f.svc.Register(context.Background(), RegisterCommand{
		Name: "Second", Email: "second@example.com", Password: "old-password", CurrentUserID: &s.User.ID,
	}); err != nil {
		t.Fatal(err)
	}
	if f.tokens.revokes != 0 {
		t.Fatalf("revokes = %d, want 0", f.tokens.revokes)
	}
}

type lockRecorder struct {
	*memUserRepo
	id    uuid.UUID
	order *[]string
}

func (r lockRecorder) GetByIDForUpdate(ctx context.Context, id uuid.UUID) (domain.User, error) {
	if id == r.id {
		*r.order = append(*r.order, "lock")
	}
	return r.memUserRepo.GetByIDForUpdate(ctx, id)
}

func (r lockRecorder) ResetPassword(ctx context.Context, id uuid.UUID, email, hash string, at time.Time) (bool, error) {
	if id == r.id {
		*r.order = append(*r.order, "lock")
	}
	return r.memUserRepo.ResetPassword(ctx, id, email, hash, at)
}

func (r lockRecorder) InvalidateSessions(ctx context.Context, id uuid.UUID) (time.Time, error) {
	if id == r.id {
		*r.order = append(*r.order, "lock")
	}
	return r.memUserRepo.InvalidateSessions(ctx, id)
}

type revokeRecorder struct {
	*memTokenRepo
	id    uuid.UUID
	order *[]string
}

func (r revokeRecorder) RevokeAllByUser(ctx context.Context, id uuid.UUID) error {
	if id == r.id {
		*r.order = append(*r.order, "revoke")
	}
	return r.memTokenRepo.RevokeAllByUser(ctx, id)
}
