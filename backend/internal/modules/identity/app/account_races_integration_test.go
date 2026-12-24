//go:build integration

package app

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/wiring/identitytest"
)

// hookedUsers runs a function inside the transaction, while its locks are held.
type hookedUsers struct {
	domain.UserRepository
	beforeCutoff, beforeEmail func()
}

func (r hookedUsers) InvalidateSessions(ctx context.Context, id uuid.UUID) (time.Time, error) {
	if r.beforeCutoff != nil {
		r.beforeCutoff()
	}
	return r.UserRepository.InvalidateSessions(ctx, id)
}

func (r hookedUsers) ChangeEmail(ctx context.Context, id uuid.UUID, email string, at time.Time) error {
	if r.beforeEmail != nil {
		r.beforeEmail()
	}
	return r.UserRepository.ChangeEmail(ctx, id, email, at)
}

// during returns a hook that starts fn and gives it time to run into the locks,
// and a function that waits for fn's result.
func during(fn func() error) (hook func(), result func() error) {
	done := make(chan error, 1)
	hook = func() {
		go func() { done <- fn() }()
		time.Sleep(300 * time.Millisecond)
	}
	return hook, func() error {
		select {
		case err := <-done:
			return err
		case <-time.After(20 * time.Second):
			return errors.New("still waiting")
		}
	}
}

type pendingChange struct {
	h       identitytest.Harness
	svc     *Service
	mail    *fakeNotifier
	session AuthSession
	issued  time.Time
	code    string
}

const pendingPassword = "super-secret-password"

func newPendingChange(t *testing.T, h identitytest.Harness, name string) *pendingChange {
	t.Helper()
	p := &pendingChange{h: h, mail: &fakeNotifier{}}
	p.svc = accountService(h, p.mail)
	p.session = registerAs(t, p.svc, name+"@example.com")
	p.issued = issuedAt(t, p.session.AccessToken)
	if _, err := p.svc.RequestEmailChange(context.Background(), p.session.User.ID, EmailChangeCommand{
		NewEmail: name + "-new@example.com", CurrentPassword: pendingPassword,
	}); err != nil {
		t.Fatalf("request: %v", err)
	}
	p.code = p.mail.sent[len(p.mail.sent)-1].code
	return p
}

// hooked is the service with a hook in its transactions.
func (p *pendingChange) hooked(users hookedUsers) *Service {
	users.UserRepository = p.h.Users
	svc := accountService(p.h, p.mail)
	svc.users = users
	return svc
}

func (p *pendingChange) confirm(svc *Service) error {
	_, err := svc.ConfirmEmailChange(context.Background(), p.session.User.ID, p.issued, p.code, "vi")
	return err
}

func (p *pendingChange) changePassword(svc *Service) error {
	_, err := svc.ChangePassword(context.Background(), p.session.User.ID, ChangePasswordCommand{
		CurrentPassword: pendingPassword, NewPassword: "another-password", TokenIssuedAt: p.issued,
	})
	return err
}

// resetter asks for a reset code and returns the reset with it.
func (p *pendingChange) resetter(t *testing.T) func(svc *Service) error {
	t.Helper()
	address := p.session.User.Email
	if err := p.svc.ForgotPassword(context.Background(), address, "vi"); err != nil {
		t.Fatal(err)
	}
	code := p.mail.sent[len(p.mail.sent)-1].code
	return func(svc *Service) error {
		return svc.ResetPassword(context.Background(), ResetPasswordCommand{Email: address, Code: code, NewPassword: "another-password"})
	}
}

func (p *pendingChange) wantUser(t *testing.T, isChanged bool, password string) {
	t.Helper()
	user, err := p.h.Users.GetByID(context.Background(), p.session.User.ID)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(user.Email, "-new@") != isChanged || !p.h.Hasher.Compare(user.PasswordHash, password) {
		t.Fatalf("email %q, want changed %v with password %q", user.Email, isChanged, password)
	}
}

// The sessions are being ended when somebody confirms the waiting change.
func TestConfirmEmailChange_DuringASessionRestart(t *testing.T) {
	h := identitytest.New(t)

	t.Run("password change", func(t *testing.T) {
		p := newPendingChange(t, h, "a")
		hook, confirmed := during(func() error { return p.confirm(p.svc) })
		if err := p.changePassword(p.hooked(hookedUsers{beforeCutoff: hook})); err != nil {
			t.Fatal(err)
		}
		if err := confirmed(); errCode(err) != "CODE_EXPIRED" {
			t.Fatalf("confirm = %v", err)
		}
		p.wantUser(t, false, "another-password")
	})
	t.Run("password reset", func(t *testing.T) {
		p := newPendingChange(t, h, "b")
		reset := p.resetter(t)
		hook, confirmed := during(func() error { return p.confirm(p.svc) })
		if err := reset(p.hooked(hookedUsers{beforeCutoff: hook})); err != nil {
			t.Fatal(err)
		}
		if err := confirmed(); errCode(err) != "CODE_EXPIRED" {
			t.Fatalf("confirm = %v", err)
		}
		p.wantUser(t, false, "another-password")
	})
	// This one keeps the code, so only the check on the locked row refuses.
	t.Run("revoke others", func(t *testing.T) {
		p := newPendingChange(t, h, "c")
		time.Sleep(1100 * time.Millisecond) // token times have second precision
		hook, confirmed := during(func() error { return p.confirm(p.svc) })
		if _, err := p.hooked(hookedUsers{beforeCutoff: hook}).RevokeOtherSessions(context.Background(), p.session.User.ID, p.issued); err != nil {
			t.Fatal(err)
		}
		if err := confirmed(); errCode(err) != "SESSION_INVALID" {
			t.Fatalf("confirm = %v", err)
		}
		p.wantUser(t, false, pendingPassword)
	})
}

// The other way round: the confirmation holds its locks when the new password comes.
func TestNewPassword_DuringAnEmailConfirmation(t *testing.T) {
	h := identitytest.New(t)

	t.Run("password change", func(t *testing.T) {
		p := newPendingChange(t, h, "a")
		hook, changed := during(func() error { return p.changePassword(p.svc) })
		if err := p.confirm(p.hooked(hookedUsers{beforeEmail: hook})); err != nil {
			t.Fatal(err)
		}
		if err := changed(); err != nil {
			t.Fatalf("password change = %v", err)
		}
		p.wantUser(t, true, "another-password")
	})
	// The reset code went to the old address, which the confirmation voids.
	t.Run("password reset", func(t *testing.T) {
		p := newPendingChange(t, h, "b")
		reset := p.resetter(t)
		hook, done := during(func() error { return reset(p.svc) })
		if err := p.confirm(p.hooked(hookedUsers{beforeEmail: hook})); err != nil {
			t.Fatal(err)
		}
		if err := done(); errCode(err) != "RESET_CODE_INVALID" {
			t.Fatalf("reset = %v", err)
		}
		p.wantUser(t, true, pendingPassword)
	})
}

// Every order the scheduler finds: no deadlock, and never a change confirmed by
// a code that a new password had voided.
func TestNewPasswordAndEmailConfirmation_Parallel(t *testing.T) {
	h := identitytest.New(t)
	for round := range 10 {
		p := newPendingChange(t, h, fmt.Sprintf("r%d", round))
		reset := p.resetter(t)
		got := together(
			func() error { return p.confirm(p.svc) },
			func() error { return reset(p.svc) },
			func() error { return p.changePassword(p.svc) },
		)
		for i, allowed := range []string{"CODE_EXPIRED|SESSION_INVALID", "RESET_CODE_INVALID", "CURRENT_PASSWORD_WRONG|SESSION_INVALID"} {
			if got[i] != nil && !strings.Contains(allowed, errCode(got[i])) || (got[i] != nil && errCode(got[i]) == "") {
				t.Fatalf("round %d, request %d: %v", round, i, got[i])
			}
		}
		if got[0] == nil && got[1] == nil {
			t.Fatalf("round %d: both the change and the reset for the old address went through", round)
		}
		if _, err := h.Challenges.SpendAttempt(context.Background(), p.session.User.ID, domain.PurposeChangeEmail, time.Now()); err == nil {
			t.Fatalf("round %d: the change code still works", round)
		}
	}
}

// The sign-in's transaction begins before the cutoff and ends after it.
func TestLogin_DuringASessionRestart(t *testing.T) {
	ctx := context.Background()
	h := identitytest.New(t)
	svc := accountService(h, &fakeNotifier{})
	s := registerAs(t, svc, "alex@example.com")

	var signedIn AuthSession
	hook, done := during(func() (err error) {
		signedIn, err = svc.Login(ctx, LoginCommand{Email: "alex@example.com", Password: pendingPassword})
		return err
	})
	err := h.UoW.WithinTransaction(ctx, func(txCtx context.Context) error {
		_, err := svc.restartSessionsInTx(txCtx, s.User, nil, func(domain.User) error { hook(); return nil })
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := done(); err != nil {
		t.Fatalf("login = %v", err)
	}
	if _, err := svc.Refresh(ctx, signedIn.RefreshToken); err != nil {
		t.Fatalf("first refresh of the new session = %v", err)
	}
}

func TestUpdateProfile_FormerNameBackInTheDatabase(t *testing.T) {
	ctx := context.Background()
	h := identitytest.New(t)
	svc := accountService(h, &fakeNotifier{})
	a, b := registerAs(t, svc, "a@example.com"), registerAs(t, svc, "b@example.com")
	old := strings.Repeat("x", 60) + "-1f2e"
	// As such a name came to be: generated, before the rules.
	if _, err := h.Users.UpdateProfile(ctx, a.User.ID, a.User.Name, old); err != nil {
		t.Fatal(err)
	}
	if err := renameTo(svc, a, "short-name")(); err != nil {
		t.Fatal(err)
	}
	if err := renameTo(svc, b, old)(); errCode(err) != "USERNAME_INVALID" {
		t.Fatalf("another account = %v", err)
	}
	if err := renameTo(svc, a, "x\x00y")(); errCode(err) != "USERNAME_INVALID" {
		t.Fatalf("a name no database takes = %v", err)
	}
	if err := renameTo(svc, a, old)(); err != nil {
		t.Fatalf("take back = %v", err)
	}
}
