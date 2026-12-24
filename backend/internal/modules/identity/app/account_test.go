package app

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"
	"testing/synctest"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// memUsernames keeps released names; current holders are read from the users.
type memUsernames struct {
	users    *memUserRepo
	released map[string]releasedName
	locked   []string
}

type releasedName struct {
	userID uuid.UUID
	at     time.Time
}

func (r *memUsernames) Lock(_ context.Context, names ...string) error {
	r.locked = append(r.locked, names...)
	return nil
}

func (r *memUsernames) HeldByOther(_ context.Context, name string, userID uuid.UUID) (bool, error) {
	for id, u := range r.users.byID {
		if id != userID && u.Username == name {
			return true, nil
		}
	}
	former, ok := r.released[name]
	return ok && former.userID != userID, nil
}

func (r *memUsernames) ReleasedBy(_ context.Context, userID uuid.UUID, name string) (bool, error) {
	former, ok := r.released[name]
	return ok && former.userID == userID, nil
}

func (r *memUsernames) CountReleased(_ context.Context, userID uuid.UUID, since time.Time, except string) (int, error) {
	n := 0
	for name, former := range r.released {
		if former.userID == userID && former.at.After(since) && name != except {
			n++
		}
	}
	return n, nil
}

func (r *memUsernames) Release(_ context.Context, userID uuid.UUID, name string, at time.Time) error {
	r.released[name] = releasedName{userID: userID, at: at}
	return nil
}

// storedResponses records whose stored responses were deleted.
type storedResponses struct {
	deleted []uuid.UUID
	err     error
}

func (s *storedResponses) DeleteByUser(_ context.Context, userID uuid.UUID) error {
	if s.err != nil {
		return s.err
	}
	s.deleted = append(s.deleted, userID)
	return nil
}

type changeFixture struct {
	*accountFixture
	names     *memUsernames
	responses *storedResponses
}

func newChangeFixture() *changeFixture {
	f := newAccountFixture()
	c := &changeFixture{
		accountFixture: f,
		names:          &memUsernames{users: f.users, released: map[string]releasedName{}},
		responses:      &storedResponses{},
	}
	f.svc.WithUsernames(c.names).WithStoredResponses(c.responses)
	return c
}

func (f *changeFixture) rename(id uuid.UUID, username string) error {
	_, err := f.svc.UpdateProfile(context.Background(), id, UpdateProfileCommand{Username: &username})
	return err
}

func (f *changeFixture) confirmed(t *testing.T) AuthSession {
	t.Helper()
	s := f.register(t)
	if _, err := f.svc.ConfirmEmail(context.Background(), s.User.ID, f.lastCode()); err != nil {
		t.Fatal(err)
	}
	return s
}

func (f *changeFixture) guest(t *testing.T) uuid.UUID {
	t.Helper()
	s, err := f.svc.StartGuest(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	return s.User.ID
}

func ptr(s string) *string { return &s }

func TestUpdateProfile(t *testing.T) {
	ctx := context.Background()
	f := newChangeFixture()
	s := f.register(t)
	old := s.User.Username

	user, err := f.svc.UpdateProfile(ctx, s.User.ID, UpdateProfileCommand{Name: ptr("  Nguyễn An  "), Username: ptr("nguyen-an")})
	if err != nil || user.Name != "Nguyễn An" || user.Username != "nguyen-an" {
		t.Fatalf("update = %+v, %v", user, err)
	}
	if got := f.names.released[old]; got.userID != s.User.ID || !got.at.Equal(f.now) {
		t.Fatalf("released = %+v", f.names.released)
	}
	if !slices.Contains(f.names.locked, old) || !slices.Contains(f.names.locked, "nguyen-an") {
		t.Fatalf("locked = %v, want both names", f.names.locked)
	}

	// Either field alone; nothing sent changes nothing.
	user, err = f.svc.UpdateProfile(ctx, s.User.ID, UpdateProfileCommand{})
	if err != nil || user.Name != "Nguyễn An" || user.Username != "nguyen-an" {
		t.Fatalf("empty update = %+v, %v", user, err)
	}
	for _, name := range []string{"A", strings.Repeat("ễ", 101), "   "} {
		_, err := f.svc.UpdateProfile(ctx, s.User.ID, UpdateProfileCommand{Name: &name})
		wantCode(t, err, "VALIDATION_ERROR", nil)
	}
	if _, err := f.svc.UpdateProfile(ctx, s.User.ID, UpdateProfileCommand{Name: ptr(strings.Repeat("ễ", 100))}); err != nil {
		t.Fatalf("100 characters: %v", err)
	}
	wantCode(t, f.rename(s.User.ID, "Nguyen"), "USERNAME_INVALID", nil)
	wantCode(t, f.rename(s.User.ID, "admin"), "USERNAME_RESERVED", nil)
	wantCode(t, f.rename(f.guest(t), "someone"), "REGISTRATION_REQUIRED", nil)
}

// A name from before the rules stays until it is changed.
func TestUpdateProfile_UnchangedOldStyleValuesAreAccepted(t *testing.T) {
	ctx := context.Background()
	f := newChangeFixture()
	s := f.register(t)
	u := f.users.byID[s.User.ID]
	u.Username, u.Name = "An_Old.Name", strings.Repeat("a", 110)
	f.users.byID[u.ID], f.users.byEmail[u.Email] = u, u

	got, err := f.svc.UpdateProfile(ctx, u.ID, UpdateProfileCommand{Name: ptr("New Name"), Username: ptr("An_Old.Name")})
	if err != nil || got.Name != "New Name" || got.Username != "An_Old.Name" {
		t.Fatalf("name only = %+v, %v", got, err)
	}
	u = f.users.byID[s.User.ID]
	u.Name = strings.Repeat("a", 110)
	f.users.byID[u.ID] = u
	got, err = f.svc.UpdateProfile(ctx, u.ID, UpdateProfileCommand{Name: &u.Name, Username: ptr("new-name")})
	if err != nil || got.Username != "new-name" {
		t.Fatalf("username only = %+v, %v", got, err)
	}
}

func TestUpdateProfile_TakenAndFormerNames(t *testing.T) {
	ctx := context.Background()
	f := newChangeFixture()
	a := f.register(t)
	b, err := f.svc.Register(ctx, RegisterCommand{Name: "Binh", Email: "binh@example.com", Password: "old-password"})
	if err != nil {
		t.Fatal(err)
	}
	if err := f.rename(a.User.ID, "first"); err != nil {
		t.Fatal(err)
	}
	wantCode(t, f.rename(b.User.ID, "first"), "USERNAME_TAKEN", nil)
	if err := f.rename(a.User.ID, "second"); err != nil {
		t.Fatal(err)
	}
	wantCode(t, f.rename(b.User.ID, "first"), "USERNAME_TAKEN", nil)
	if err := f.rename(a.User.ID, "first"); err != nil {
		t.Fatalf("taking back an own former name: %v", err)
	}
	if _, ok := f.names.released["first"]; !ok {
		t.Fatal("the row of a name taken back stays")
	}
}

func TestUpdateProfile_ThreeNamesIn30Days(t *testing.T) {
	f := newChangeFixture()
	s := f.register(t)
	for _, name := range []string{"name-b", "name-c", "name-d"} {
		if err := f.rename(s.User.ID, name); err != nil {
			t.Fatalf("%s: %v", name, err)
		}
	}
	err := f.rename(s.User.ID, "name-e")
	wantCode(t, err, "USERNAME_CHANGE_LIMIT", nil)
	if !errs.IsKind(err, errs.KindTooManyRequests) {
		t.Fatalf("kind = %v", err)
	}
	// Going back to name-c releases name-d, which was never released.
	if err := f.rename(s.User.ID, "name-c"); err == nil {
		t.Fatal("leaving name-d would release a fourth distinct name")
	}
	f.now = f.now.Add(30*24*time.Hour + time.Second)
	if err := f.rename(s.User.ID, "name-e"); err != nil {
		t.Fatalf("after 30 days: %v", err)
	}
}

func (f *changeFixture) requestChange(id uuid.UUID, email, password string) error {
	_, err := f.svc.RequestEmailChange(context.Background(), id, EmailChangeCommand{
		NewEmail: email, CurrentPassword: password, Locale: "ja",
	})
	return err
}

func (f *changeFixture) confirmChange(id uuid.UUID, code string) (domain.User, error) {
	return f.svc.ConfirmEmailChange(context.Background(), id, f.now, code, "ja")
}

func TestRequestEmailChange(t *testing.T) {
	ctx := context.Background()
	f := newChangeFixture()
	s := f.confirmed(t)
	other, err := f.svc.Register(ctx, RegisterCommand{Name: "Binh", Email: "binh@example.com", Password: "old-password"})
	if err != nil {
		t.Fatal(err)
	}
	sent := len(f.notifier.sent)
	permits := 0
	request := func(email, password string) error {
		_, err := f.svc.RequestEmailChange(ctx, s.User.ID, EmailChangeCommand{
			NewEmail: email, CurrentPassword: password, Locale: "ja",
			Permit: func() error { permits++; return nil },
		})
		return err
	}

	// The password comes first: nothing is said about the address without it.
	err = request(other.User.Email, "wrong-password")
	wantCode(t, err, "CURRENT_PASSWORD_WRONG", nil)
	if !errs.IsKind(err, errs.KindForbidden) {
		t.Fatalf("kind = %v", err)
	}
	wantCode(t, request(" BINH@example.com ", "old-password"), "EMAIL_TAKEN", nil)
	wantCode(t, request("An@Example.com", "old-password"), "EMAIL_UNCHANGED", nil)
	wantCode(t, request("not-an-address", "old-password"), "VALIDATION_ERROR", nil)
	wantCode(t, f.requestChange(f.guest(t), "x@example.com", "old-password"), "REGISTRATION_REQUIRED", nil)
	if permits != 0 || len(f.notifier.sent) != sent {
		t.Fatalf("a refused press must neither count nor send: %d permits", permits)
	}

	if err := request(" New@Example.com ", "old-password"); err != nil {
		t.Fatal(err)
	}
	got := f.notifier.sent[len(f.notifier.sent)-1]
	if got.to != "new@example.com" || got.purpose != domain.PurposeChangeEmail || got.locale != "ja" || permits != 1 {
		t.Fatalf("sent = %+v, permits %d", got, permits)
	}
	if f.users.byID[s.User.ID].Email != "an@example.com" {
		t.Fatal("the old address stays until the new one is confirmed")
	}
	wantCode(t, request("new@example.com", "old-password"), "CODE_COOLDOWN", nil)
	if permits != 1 {
		t.Fatal("a press within the cooldown must not count")
	}

	f.notifier.disabled = true
	wantCode(t, request("new@example.com", "old-password"), "EMAIL_NOT_CONFIGURED", nil)
}

func TestRequestEmailChange_RefusedByTheLimitSendsNothing(t *testing.T) {
	f := newChangeFixture()
	s := f.confirmed(t)
	sent := len(f.notifier.sent)
	limit := errs.TooManyRequests("EMAIL_LIMIT", "x")
	_, err := f.svc.RequestEmailChange(context.Background(), s.User.ID, EmailChangeCommand{
		NewEmail: "new@example.com", CurrentPassword: "old-password", Permit: func() error { return limit },
	})
	if !errors.Is(err, limit) || len(f.notifier.sent) != sent {
		t.Fatalf("err = %v, sent %d", err, len(f.notifier.sent)-sent)
	}
}

func TestResendEmailChange(t *testing.T) {
	ctx := context.Background()
	f := newChangeFixture()
	s := f.confirmed(t)
	resend := func() error { return f.svc.ResendEmailChange(ctx, s.User.ID, "ko", nil) }

	wantCode(t, resend(), "CODE_EXPIRED", nil)
	if err := f.requestChange(s.User.ID, "new@example.com", "old-password"); err != nil {
		t.Fatal(err)
	}
	first := f.lastCode()
	wantCode(t, resend(), "CODE_COOLDOWN", nil)
	f.now = f.now.Add(domain.CodeCooldown)
	if err := resend(); err != nil {
		t.Fatal(err)
	}
	got := f.notifier.sent[len(f.notifier.sent)-1]
	if got.to != "new@example.com" || got.locale != "ko" || got.code == first {
		t.Fatalf("sent = %+v", got)
	}
	_, err := f.confirmChange(s.User.ID, first)
	wantCode(t, err, "CODE_INVALID", map[string]any{"attemptsLeft": 4})

	f.now = f.now.Add(domain.CodeTTL)
	wantCode(t, resend(), "CODE_EXPIRED", nil)

	if err := f.requestChange(s.User.ID, "new@example.com", "old-password"); err != nil {
		t.Fatal(err)
	}
	f.now = f.now.Add(domain.CodeCooldown)
	if _, err := f.users.Create(ctx, domain.User{Email: "new@example.com"}); err != nil {
		t.Fatal(err)
	}
	wantCode(t, resend(), "EMAIL_TAKEN", nil)
}

func TestConfirmEmailChange(t *testing.T) {
	ctx := context.Background()
	f := newChangeFixture()
	s := f.confirmed(t)
	if err := f.requestChange(s.User.ID, "new@example.com", "old-password"); err != nil {
		t.Fatal(err)
	}
	code := f.lastCode()
	f.now = f.now.Add(time.Minute)
	f.forgot(t, "an@example.com")
	rollbacks := f.uow.rollbacks

	_, err := f.confirmChange(s.User.ID, "999999")
	wantCode(t, err, "CODE_INVALID", map[string]any{"attemptsLeft": 4})
	if f.uow.rollbacks != rollbacks {
		t.Fatal("a wrong code must commit, or the spent attempt is lost")
	}

	user, err := f.confirmChange(s.User.ID, code)
	if err != nil || user.Email != "new@example.com" || user.EmailVerifiedAt == nil || !user.EmailVerifiedAt.Equal(f.now) {
		t.Fatalf("confirm = %+v, %v", user, err)
	}
	for _, p := range []domain.ChallengePurpose{domain.PurposeVerifyEmail, domain.PurposeResetPassword} {
		if _, err := f.repo.Get(ctx, s.User.ID, p); !errs.IsKind(err, errs.KindNotFound) {
			t.Fatalf("%s challenge left: %v", p, err)
		}
	}
	want := sentNotice{to: "an@example.com", locale: "ja", kind: domain.NoticeEmailChanged}
	if len(f.notifier.notices) != 1 || f.notifier.notices[0] != want {
		t.Fatalf("notices = %+v", f.notifier.notices)
	}

	// A second press, or a second tab: success, and no second notice.
	for _, again := range []string{code, "999999", "12"} {
		user, err = f.confirmChange(s.User.ID, again)
		if err != nil || user.Email != "new@example.com" {
			t.Fatalf("again with %q = %+v, %v", again, user, err)
		}
	}
	if len(f.notifier.notices) != 1 {
		t.Fatalf("notices = %+v", f.notifier.notices)
	}
}

func TestConfirmEmailChange_UnconfirmedOldAddressGetsNoNotice(t *testing.T) {
	f := newChangeFixture()
	s := f.register(t)
	if err := f.requestChange(s.User.ID, "new@example.com", "old-password"); err != nil {
		t.Fatal(err)
	}
	user, err := f.confirmChange(s.User.ID, f.lastCode())
	if err != nil || user.EmailVerifiedAt == nil || len(f.notifier.notices) != 0 {
		t.Fatalf("confirm = %+v, %v, notices %v", user, err, f.notifier.notices)
	}
}

func TestConfirmEmailChange_AddressTakenMeanwhile(t *testing.T) {
	ctx := context.Background()
	f := newChangeFixture()
	s := f.confirmed(t)
	if err := f.requestChange(s.User.ID, "new@example.com", "old-password"); err != nil {
		t.Fatal(err)
	}
	if _, err := f.users.Create(ctx, domain.User{Email: "new@example.com"}); err != nil {
		t.Fatal(err)
	}
	_, err := f.confirmChange(s.User.ID, f.lastCode())
	wantCode(t, err, "EMAIL_TAKEN", nil)
	if f.users.byID[s.User.ID].Email != "an@example.com" || len(f.notifier.notices) != 0 {
		t.Fatal("nothing must change")
	}
}

func TestCancelEmailChange(t *testing.T) {
	ctx := context.Background()
	f := newChangeFixture()
	s := f.confirmed(t)
	if err := f.requestChange(s.User.ID, "new@example.com", "old-password"); err != nil {
		t.Fatal(err)
	}
	code := f.lastCode()
	for range 2 {
		if err := f.svc.CancelEmailChange(ctx, s.User.ID); err != nil {
			t.Fatal(err)
		}
	}
	_, err := f.confirmChange(s.User.ID, code)
	wantCode(t, err, "CODE_EXPIRED", nil)
	wantCode(t, f.svc.CancelEmailChange(ctx, f.guest(t)), "REGISTRATION_REQUIRED", nil)
}

// recordOrder notes when refresh tokens are revoked and when the user row is taken.
func (f *changeFixture) recordOrder(id uuid.UUID) *[]string {
	order := &[]string{}
	f.svc.users = lockRecorder{memUserRepo: f.users, id: id, order: order}
	f.svc.tokens = revokeRecorder{memTokenRepo: f.tokens, id: id, order: order}
	return order
}

func wantRevokedBeforeLocked(t *testing.T, order []string) {
	t.Helper()
	if len(order) < 2 || order[0] != "revoke" || !slices.Contains(order, "lock") {
		t.Fatalf("order = %v, want the revocation before the user row", order)
	}
}

func TestChangePassword(t *testing.T) {
	ctx := context.Background()
	f := newChangeFixture()
	s := f.register(t)
	change := func(current, next string) (AuthSession, error) {
		return f.svc.ChangePassword(ctx, s.User.ID, ChangePasswordCommand{
			CurrentPassword: current, NewPassword: next, Locale: "ko", TokenIssuedAt: f.now,
		})
	}

	_, err := change("wrong-password", "new-password")
	wantCode(t, err, "CURRENT_PASSWORD_WRONG", nil)
	_, err = change("old-password", "short")
	wantCode(t, err, "VALIDATION_ERROR", nil)
	_, err = change("old-password", strings.Repeat("a", 73))
	wantCode(t, err, "PASSWORD_TOO_LONG", nil)
	if f.users.byID[s.User.ID].PasswordHash != "hashed:old-password" || len(f.tokens.tokens) != 1 {
		t.Fatal("a refused change must change nothing")
	}

	order := f.recordOrder(s.User.ID)
	fresh, err := change("old-password", "new-password")
	if err != nil {
		t.Fatal(err)
	}
	wantRevokedBeforeLocked(t, *order)
	if f.users.byID[s.User.ID].PasswordHash != "hashed:new-password" || len(f.agents.revoked) != 0 {
		t.Fatalf("hash = %q, agent revocations %d", f.users.byID[s.User.ID].PasswordHash, len(f.agents.revoked))
	}
	if _, err := f.svc.Refresh(ctx, s.RefreshToken); err == nil {
		t.Fatal("the old refresh token must be revoked")
	}
	if _, err := f.svc.Refresh(ctx, fresh.RefreshToken); err != nil || fresh.AccessToken == "" {
		t.Fatalf("the returned session must work: %v", err)
	}
	want := sentNotice{to: "an@example.com", locale: "ko", kind: domain.NoticePasswordChanged}
	if len(f.notifier.notices) != 1 || f.notifier.notices[0] != want {
		t.Fatalf("notices = %+v", f.notifier.notices)
	}
}

func TestChangePassword_NoticeFailureDoesNotUndoIt(t *testing.T) {
	f := newChangeFixture()
	s := f.register(t)
	f.notifier.err = errors.New("resend down")
	if _, err := f.svc.ChangePassword(context.Background(), s.User.ID, ChangePasswordCommand{
		CurrentPassword: "old-password", NewPassword: "new-password", TokenIssuedAt: f.now,
	}); err != nil {
		t.Fatal(err)
	}
}

func TestRevokeOtherSessions(t *testing.T) {
	ctx := context.Background()
	f := newChangeFixture()
	s := f.register(t)
	order := f.recordOrder(s.User.ID)

	fresh, err := f.svc.RevokeOtherSessions(ctx, s.User.ID, f.now)
	if err != nil {
		t.Fatal(err)
	}
	wantRevokedBeforeLocked(t, *order)
	if len(f.tokens.tokens) != 1 || len(f.agents.revoked) != 0 || fresh.User.ID != s.User.ID {
		t.Fatalf("tokens %d, agent revocations %d", len(f.tokens.tokens), len(f.agents.revoked))
	}
	if _, err := f.svc.Refresh(ctx, fresh.RefreshToken); err != nil {
		t.Fatalf("the returned session must work: %v", err)
	}
	_, err = f.svc.RevokeOtherSessions(ctx, f.guest(t), f.now)
	wantCode(t, err, "REGISTRATION_REQUIRED", nil)
}

// The sessions can be ended by a parallel request after the middleware's check.
func TestSessionEndedBeforeTheUserRowWasTaken(t *testing.T) {
	ctx := context.Background()
	for name, act := range map[string]func(f *changeFixture, id uuid.UUID, issuedAt time.Time) error{
		"revoke others": func(f *changeFixture, id uuid.UUID, issuedAt time.Time) error {
			_, err := f.svc.RevokeOtherSessions(ctx, id, issuedAt)
			return err
		},
		"password change": func(f *changeFixture, id uuid.UUID, issuedAt time.Time) error {
			_, err := f.svc.ChangePassword(ctx, id, ChangePasswordCommand{
				CurrentPassword: "old-password", NewPassword: "new-password", TokenIssuedAt: issuedAt,
			})
			return err
		},
		"email change": func(f *changeFixture, id uuid.UUID, issuedAt time.Time) error {
			if err := f.requestChange(id, "new@example.com", "old-password"); err != nil {
				return err
			}
			_, err := f.svc.ConfirmEmailChange(ctx, id, issuedAt, f.lastCode(), "vi")
			return err
		},
		"deletion": func(f *changeFixture, id uuid.UUID, issuedAt time.Time) error {
			return f.svc.DeleteAccount(ctx, id, DeleteAccountCommand{CurrentPassword: "old-password", TokenIssuedAt: issuedAt})
		},
	} {
		t.Run(name, func(t *testing.T) {
			f := newChangeFixture()
			s := f.register(t)
			if _, err := f.users.InvalidateSessions(ctx, s.User.ID); err != nil {
				t.Fatal(err)
			}
			rollbacks := f.uow.rollbacks
			err := act(f, s.User.ID, f.now.Add(-time.Minute))
			wantCode(t, err, "SESSION_INVALID", nil)
			u, ok := f.users.byID[s.User.ID]
			if f.uow.rollbacks != rollbacks+1 || !ok || u.PasswordHash != "hashed:old-password" || u.Email != "an@example.com" || len(f.notifier.notices) != 0 {
				t.Fatalf("want a rollback and no effect: %d rollbacks, user %v", f.uow.rollbacks-rollbacks, ok)
			}
		})
	}
}

func TestDeleteAccount(t *testing.T) {
	ctx := context.Background()
	f := newChangeFixture()
	s := f.register(t)
	remove := func(password string) error {
		return f.svc.DeleteAccount(ctx, s.User.ID, DeleteAccountCommand{CurrentPassword: password, Locale: "vi", TokenIssuedAt: f.now})
	}

	wantCode(t, remove("wrong-password"), "CURRENT_PASSWORD_WRONG", nil)
	if _, ok := f.users.byID[s.User.ID]; !ok || len(f.responses.deleted) != 0 || len(f.tokens.tokens) != 1 {
		t.Fatal("a wrong password must delete nothing")
	}
	wantCode(t, f.svc.DeleteAccount(ctx, f.guest(t), DeleteAccountCommand{CurrentPassword: "x"}), "REGISTRATION_REQUIRED", nil)

	order := f.recordOrder(s.User.ID)
	if err := remove("old-password"); err != nil {
		t.Fatal(err)
	}
	wantRevokedBeforeLocked(t, *order)
	if _, ok := f.users.byID[s.User.ID]; ok || !slices.Equal(f.responses.deleted, []uuid.UUID{s.User.ID}) {
		t.Fatalf("user left or stored responses kept: %v", f.responses.deleted)
	}
	if _, err := f.repo.Get(ctx, s.User.ID, domain.PurposeVerifyEmail); !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("challenge left: %v", err)
	}
	want := sentNotice{to: "an@example.com", locale: "vi", kind: domain.NoticeAccountDeleted}
	if len(f.notifier.notices) != 1 || f.notifier.notices[0] != want {
		t.Fatalf("notices = %+v", f.notifier.notices)
	}
}

func TestDeleteAccount_FailureSendsNoNotice(t *testing.T) {
	f := newChangeFixture()
	s := f.register(t)
	f.responses.err = errors.New("store down")
	err := f.svc.DeleteAccount(context.Background(), s.User.ID, DeleteAccountCommand{CurrentPassword: "old-password", TokenIssuedAt: f.now})
	if err == nil || len(f.notifier.notices) != 0 || f.uow.rollbacks != 1 {
		t.Fatalf("err = %v, notices %v", err, f.notifier.notices)
	}
}

// slowNotifier is a mail provider that never answers a notice.
type slowNotifier struct{ fakeNotifier }

func (n *slowNotifier) SendNotice(ctx context.Context, _ string, _ domain.NoticeKind, _ string) error {
	<-ctx.Done()
	return ctx.Err()
}

// The change is done and the old sessions are dead; only the answer with the new
// one is still missing.
func TestNotices_ASlowProviderHoldsTheAnswerForTwoSecondsAtMost(t *testing.T) {
	ctx := context.Background()
	for name, act := range map[string]func(f *changeFixture, id uuid.UUID) error{
		"password change": func(f *changeFixture, id uuid.UUID) error {
			s, err := f.svc.ChangePassword(ctx, id, ChangePasswordCommand{
				CurrentPassword: "old-password", NewPassword: "new-password", TokenIssuedAt: f.now,
			})
			if err == nil && s.RefreshToken == "" {
				return errors.New("no session")
			}
			return err
		},
		"email change": func(f *changeFixture, id uuid.UUID) error {
			_, err := f.confirmChange(id, f.lastCode())
			return err
		},
		"deletion": func(f *changeFixture, id uuid.UUID) error {
			return f.svc.DeleteAccount(ctx, id, DeleteAccountCommand{CurrentPassword: "old-password", TokenIssuedAt: f.now})
		},
	} {
		t.Run(name, func(t *testing.T) {
			synctest.Test(t, func(t *testing.T) {
				f := newChangeFixture()
				s := f.confirmed(t)
				if err := f.requestChange(s.User.ID, "new@example.com", "old-password"); err != nil {
					t.Fatal(err)
				}
				f.svc.notifier = &slowNotifier{}
				start := time.Now()
				if err := act(f, s.User.ID); err != nil {
					t.Fatal(err)
				}
				if took := time.Since(start); took > 2*time.Second {
					t.Fatalf("the answer took %v", took)
				}
			})
		})
	}
}

// Whoever knew the old password may have asked for the change.
func TestNewPasswordVoidsAWaitingEmailChange(t *testing.T) {
	ctx := context.Background()
	for name, setPassword := range map[string]func(t *testing.T, f *changeFixture, id uuid.UUID) error{
		"change": func(_ *testing.T, f *changeFixture, id uuid.UUID) error {
			_, err := f.svc.ChangePassword(ctx, id, ChangePasswordCommand{
				CurrentPassword: "old-password", NewPassword: "new-password", TokenIssuedAt: f.now,
			})
			return err
		},
		"reset": func(t *testing.T, f *changeFixture, _ uuid.UUID) error {
			f.forgot(t, "an@example.com")
			return f.reset("an@example.com", f.lastCode(), "new-password")
		},
	} {
		t.Run(name, func(t *testing.T) {
			f := newChangeFixture()
			s := f.confirmed(t)
			if err := f.requestChange(s.User.ID, "new@example.com", "old-password"); err != nil {
				t.Fatal(err)
			}
			code := f.lastCode()
			if err := setPassword(t, f, s.User.ID); err != nil {
				t.Fatal(err)
			}
			_, err := f.confirmChange(s.User.ID, code)
			wantCode(t, err, "CODE_EXPIRED", nil)
			if got := f.users.byID[s.User.ID].Email; got != "an@example.com" {
				t.Fatalf("email = %q", got)
			}
		})
	}
}

// Names from before today's rules, and names reserved later, still belong to
// whoever had them.
func TestUpdateProfile_TakesBackAFormerNameTheRulesRefuse(t *testing.T) {
	f := newChangeFixture()
	a := f.register(t)
	other, err := f.svc.Register(context.Background(), RegisterCommand{Name: "Binh", Email: "binh@example.com", Password: "old-password"})
	if err != nil {
		t.Fatal(err)
	}
	long := strings.Repeat("a", 45) + "-1f2e"
	for _, old := range []string{long, "ab", "support"} {
		u := f.users.byID[a.User.ID]
		u.Username = old
		f.users.byID[a.User.ID] = u
		if err := f.rename(a.User.ID, "short-name"); err != nil {
			t.Fatal(err)
		}
		if err := f.rename(other.User.ID, old); err == nil {
			t.Fatalf("%q was given to another account", old)
		}
		if err := f.rename(a.User.ID, old); err != nil {
			t.Fatalf("taking back %q: %v", old, err)
		}
		f.now = f.now.Add(domain.UsernameChangeWindow + time.Second)
	}
	wantCode(t, f.rename(a.User.ID, strings.Repeat("b", 41)), "USERNAME_INVALID", nil)
	wantCode(t, f.rename(a.User.ID, "admin"), "USERNAME_RESERVED", nil)
	wantCode(t, f.rename(a.User.ID, "a\x00b"), "USERNAME_INVALID", nil)
}
