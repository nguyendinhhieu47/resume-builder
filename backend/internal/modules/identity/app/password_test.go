package app

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func (f *accountFixture) forgot(t *testing.T, email string) {
	t.Helper()
	if err := f.svc.ForgotPassword(context.Background(), email, "vi"); err != nil {
		t.Fatalf("forgot %q: %v", email, err)
	}
}

func (f *accountFixture) reset(email, code, password string) error {
	return f.svc.ResetPassword(context.Background(), ResetPasswordCommand{
		Email: email, Code: code, NewPassword: password, Locale: "ko",
	})
}

func TestForgotPassword(t *testing.T) {
	f := newAccountFixture()
	f.register(t)

	f.forgot(t, "nobody@example.com")
	if len(f.notifier.sent) != 1 {
		t.Fatalf("an unknown address got mail: %+v", f.notifier.sent)
	}
	f.forgot(t, " AN@example.com ")
	got := f.notifier.sent[1]
	if got.purpose != domain.PurposeResetPassword || got.to != "an@example.com" || got.locale != "vi" {
		t.Fatalf("sent = %+v", got)
	}
	// A cooldown and a failed send look like success.
	f.forgot(t, "an@example.com")
	f.now = f.now.Add(domain.CodeCooldown)
	f.notifier.err = errors.New("resend down")
	f.forgot(t, "an@example.com")

	wantCode(t, f.svc.ForgotPassword(context.Background(), "not-an-address", "vi"), "VALIDATION_ERROR", nil)
	f.notifier.disabled = true
	wantCode(t, f.svc.ForgotPassword(context.Background(), "an@example.com", "vi"), "EMAIL_NOT_CONFIGURED", nil)
	wantCode(t, f.reset("an@example.com", "000002", "new-password"), "EMAIL_NOT_CONFIGURED", nil)
}

func TestResetPassword(t *testing.T) {
	ctx := context.Background()
	f := newAccountFixture()
	s := f.register(t)
	f.forgot(t, "an@example.com")
	commits := f.uow.commits

	if err := f.reset("AN@example.com", f.lastCode(), "new-password"); err != nil {
		t.Fatalf("reset: %v", err)
	}
	user := f.users.byID[s.User.ID]
	if user.PasswordHash != "hashed:new-password" || user.EmailVerifiedAt == nil || user.SessionsValidAfter == nil {
		t.Fatalf("user = %+v", user)
	}
	if f.uow.commits != commits+1 {
		t.Fatalf("commits = %d, want one transaction", f.uow.commits-commits)
	}
	if len(f.tokens.tokens) != 0 {
		t.Fatalf("%d refresh tokens left", len(f.tokens.tokens))
	}
	if len(f.agents.revoked) != 1 || f.agents.revoked[0] != s.User.ID {
		t.Fatalf("agent tokens revoked for %v", f.agents.revoked)
	}
	want := sentNotice{to: "an@example.com", kind: domain.NoticePasswordChanged, locale: "ko"}
	if len(f.notifier.notices) != 1 || f.notifier.notices[0] != want {
		t.Fatalf("notices = %+v", f.notifier.notices)
	}
	if _, err := f.svc.Login(ctx, LoginCommand{Email: "an@example.com", Password: "new-password"}); err != nil {
		t.Fatalf("login with the new password: %v", err)
	}
	wantCode(t, f.reset("an@example.com", f.lastCode(), "third-password"), "RESET_CODE_INVALID", nil)
}

func TestResetPassword_NoticeFailureDoesNotUndoIt(t *testing.T) {
	f := newAccountFixture()
	f.register(t)
	f.forgot(t, "an@example.com")
	f.notifier.err = errors.New("resend down")
	if err := f.reset("an@example.com", f.lastCode(), "new-password"); err != nil {
		t.Fatalf("reset: %v", err)
	}
}

func TestResetPassword_EveryCodeFailureLooksTheSame(t *testing.T) {
	f := newAccountFixture()
	s := f.register(t)
	guest, _ := f.svc.StartGuest(context.Background())
	check := func(name string, err error) {
		t.Helper()
		appErr, ok := errs.As(err)
		if !ok || appErr.Code != "RESET_CODE_INVALID" || appErr.Kind != errs.KindUnprocessable || appErr.Meta != nil {
			t.Fatalf("%s: err = %#v", name, err)
		}
	}
	check("unknown address", f.reset("nobody@example.com", "000001", "new-password"))
	check("guest", f.reset("guest@example.com", "000001", "new-password"))
	if guest.User.Email != "" {
		t.Fatal("a guest has no address")
	}
	check("never sent", f.reset("an@example.com", "000001", "new-password"))

	f.forgot(t, "an@example.com")
	code := f.lastCode()
	for range domain.MaxCodeAttempts {
		check("wrong", f.reset("an@example.com", "999999", "new-password"))
	}
	check("exhausted", f.reset("an@example.com", code, "new-password"))

	f.now = f.now.Add(domain.CodeCooldown)
	f.forgot(t, "an@example.com")
	f.now = f.now.Add(domain.CodeTTL)
	check("expired", f.reset("an@example.com", f.lastCode(), "new-password"))

	if f.users.byID[s.User.ID].PasswordHash != "hashed:old-password" {
		t.Fatal("password changed")
	}
}

func TestResetPassword_BadPasswordIsReportedFirstForEveryAddress(t *testing.T) {
	f := newAccountFixture()
	f.register(t)
	f.forgot(t, "an@example.com")
	for password, code := range map[string]string{
		"short":                 "VALIDATION_ERROR",
		"ééééééé":               "VALIDATION_ERROR", // 7 characters, 14 bytes
		strings.Repeat("a", 73): "PASSWORD_TOO_LONG",
		strings.Repeat("é", 37): "PASSWORD_TOO_LONG",
	} {
		for _, email := range []string{"an@example.com", "nobody@example.com"} {
			wantCode(t, f.reset(email, "999999", password), code, nil)
		}
	}
	for _, c := range f.repo {
		if c.Attempts != 0 {
			t.Fatalf("a refused password spent an attempt: %+v", c)
		}
	}
}

// hashCounter counts hashes, the slow part of a reset.
type hashCounter struct {
	stubHasher
	n *int
}

func (h hashCounter) Hash(raw string) (string, error) {
	*h.n++
	return h.stubHasher.Hash(raw)
}

func TestResetPassword_UnknownAddressCostsTheSameHash(t *testing.T) {
	f := newAccountFixture()
	f.register(t)
	f.forgot(t, "an@example.com")
	n := 0
	f.svc.hasher = hashCounter{n: &n}
	_ = f.reset("an@example.com", "999999", "new-password")
	known := n
	_ = f.reset("nobody@example.com", "999999", "new-password")
	if known != 1 || n-known != 1 {
		t.Fatalf("hashes: known %d, unknown %d, want 1 and 1", known, n-known)
	}
}

// resetDuringCompare changes the password right after Login has checked the old one.
type resetDuringCompare struct {
	stubHasher
	then func()
}

func (h resetDuringCompare) Compare(hashed, raw string) bool {
	ok := h.stubHasher.Compare(hashed, raw)
	h.then()
	return ok
}

func TestLogin_PasswordChangedWhileSigningIn(t *testing.T) {
	ctx := context.Background()
	f := newAccountFixture()
	s := f.register(t)
	f.svc.hasher = resetDuringCompare{then: func() {
		_, _ = f.users.ResetPassword(ctx, s.User.ID, s.User.Email, "hashed:new-password", f.now)
	}}
	tokens := len(f.tokens.tokens)
	_, err := f.svc.Login(ctx, LoginCommand{Email: "an@example.com", Password: "old-password"})
	wantCode(t, err, "INVALID_CREDENTIALS", nil)
	if len(f.tokens.tokens) != tokens {
		t.Fatal("a session was stored")
	}
}

func TestLogin_TouchFailureIssuesNothing(t *testing.T) {
	f := newAccountFixture()
	f.register(t)
	f.users.touchErr = errs.Internal("DB_DOWN", "down", nil)
	tokens := len(f.tokens.tokens)
	_, err := f.svc.Login(context.Background(), LoginCommand{Email: "an@example.com", Password: "old-password"})
	wantCode(t, err, "DB_DOWN", nil)
	if len(f.tokens.tokens) != tokens {
		t.Fatal("a session was stored")
	}
}
