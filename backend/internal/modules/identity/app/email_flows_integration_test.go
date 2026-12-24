//go:build integration

package app

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/wiring/identitytest"
)

type revokerFunc func(context.Context, uuid.UUID) error

func (f revokerFunc) RevokeAllByUser(ctx context.Context, id uuid.UUID) error { return f(ctx, id) }

func emailService(h identitytest.Harness, mail *fakeNotifier) *Service {
	return NewService(h.UoW, h.Users, h.Tokens, h.Hasher, h.Issuer).WithEmail(h.Challenges, h.Codes, mail)
}

func errCode(err error) string {
	if appErr, ok := errs.As(err); ok {
		return appErr.Code
	}
	return ""
}

// A double press or a second tab: one request confirms and the other is told the
// address is confirmed, never that the code is wrong or expired.
func TestConfirmEmail_Parallel(t *testing.T) {
	ctx := context.Background()
	h := identitytest.New(t)
	mail := &fakeNotifier{}
	svc := emailService(h, mail)

	for round := range 15 {
		s, err := svc.Register(ctx, RegisterCommand{
			Name: "Alex Mercer", Email: fmt.Sprintf("alex%d@example.com", round), Password: "super-secret-password",
		})
		if err != nil || !s.VerificationSent {
			t.Fatalf("register: %v, sent %v", err, s.VerificationSent)
		}
		code := mail.sent[len(mail.sent)-1].code

		var wg sync.WaitGroup
		results := make([]error, 2)
		start := make(chan struct{})
		for i := range results {
			wg.Add(1)
			go func() {
				defer wg.Done()
				<-start
				_, results[i] = svc.ConfirmEmail(ctx, s.User.ID, code)
			}()
		}
		close(start)
		wg.Wait()

		confirmed := 0
		for _, err := range results {
			switch {
			case err == nil:
				confirmed++
			case errCode(err) != "EMAIL_ALREADY_VERIFIED":
				t.Fatalf("round %d: %v", round, err)
			}
		}
		if confirmed != 1 {
			t.Fatalf("round %d: %d requests confirmed", round, confirmed)
		}
	}
}

func TestResetPassword_AllOrNothing(t *testing.T) {
	ctx := context.Background()
	h := identitytest.New(t)
	mail := &fakeNotifier{}
	fail := true
	svc := emailService(h, mail).WithAgentAccess(revokerFunc(func(context.Context, uuid.UUID) error {
		if fail {
			return errors.New("agent store down")
		}
		return nil
	}))
	s, err := svc.Register(ctx, RegisterCommand{Name: "Alex Mercer", Email: "alex@example.com", Password: "old-password"})
	if err != nil {
		t.Fatal(err)
	}
	if err := svc.ForgotPassword(ctx, "alex@example.com", "en"); err != nil {
		t.Fatal(err)
	}
	cmd := ResetPasswordCommand{Email: "alex@example.com", Code: mail.sent[1].code, NewPassword: "new-password", Locale: "en"}

	if err := svc.ResetPassword(ctx, cmd); err == nil {
		t.Fatal("want the revoker's error")
	}
	user, err := h.Users.GetByID(ctx, s.User.ID)
	if err != nil {
		t.Fatal(err)
	}
	if user.EmailVerifiedAt != nil || user.SessionsValidAfter != nil || !h.Hasher.Compare(user.PasswordHash, "old-password") {
		t.Fatalf("a failed reset changed the user: %+v", user)
	}
	if c, err := h.Challenges.Get(ctx, s.User.ID, domain.PurposeResetPassword); err != nil || c.ConsumedAt != nil || c.Attempts != 1 {
		t.Fatalf("code after a failed reset: %+v, %v", c, err)
	}
	if _, err := svc.Refresh(ctx, s.RefreshToken); err != nil {
		t.Fatalf("a failed reset ended the session: %v", err)
	}
	if len(mail.notices) != 0 {
		t.Fatalf("notice sent: %+v", mail.notices)
	}

	fail = false
	if err := svc.ResetPassword(ctx, cmd); err != nil {
		t.Fatalf("second try with the same code: %v", err)
	}
	user, err = h.Users.GetByID(ctx, s.User.ID)
	if err != nil {
		t.Fatal(err)
	}
	if user.EmailVerifiedAt == nil || user.SessionsValidAfter == nil || !h.Hasher.Compare(user.PasswordHash, "new-password") {
		t.Fatalf("after reset: %+v", user)
	}
}

// A login with the old password that reaches its transaction while a reset is
// still open waits for it and is refused.
func TestLogin_OverlappingReset(t *testing.T) {
	ctx := context.Background()
	h := identitytest.New(t)
	mail := &fakeNotifier{}
	svc := emailService(h, mail)
	loggedIn := make(chan error, 1)
	svc.WithAgentAccess(revokerFunc(func(context.Context, uuid.UUID) error {
		go func() {
			_, err := svc.Login(ctx, LoginCommand{Email: "alex@example.com", Password: "old-password"})
			loggedIn <- err
		}()
		// Long enough to check the old password and reach the user row.
		time.Sleep(time.Second)
		return nil
	}))
	if _, err := svc.Register(ctx, RegisterCommand{Name: "Alex Mercer", Email: "alex@example.com", Password: "old-password"}); err != nil {
		t.Fatal(err)
	}
	if err := svc.ForgotPassword(ctx, "alex@example.com", "en"); err != nil {
		t.Fatal(err)
	}
	if err := svc.ResetPassword(ctx, ResetPasswordCommand{Email: "alex@example.com", Code: mail.sent[1].code, NewPassword: "new-password"}); err != nil {
		t.Fatal(err)
	}
	if err := <-loggedIn; errCode(err) != "INVALID_CREDENTIALS" {
		t.Fatalf("overlapping login: %v", err)
	}
}
