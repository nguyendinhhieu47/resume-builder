//go:build integration

package app

import (
	"context"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/wiring/identitytest"
)

// together runs the functions at once and returns their errors.
func together(fns ...func() error) []error {
	var wg sync.WaitGroup
	results := make([]error, len(fns))
	start := make(chan struct{})
	for i, fn := range fns {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			results[i] = fn()
		}()
	}
	close(start)
	wg.Wait()
	return results
}

func accountService(h identitytest.Harness, mail *fakeNotifier) *Service {
	return emailService(h, mail).WithUsernames(h.Usernames)
}

func registerAs(t *testing.T, svc *Service, email string) AuthSession {
	t.Helper()
	s, err := svc.Register(context.Background(), RegisterCommand{
		Name: "Alex Mercer", Email: email, Password: "super-secret-password",
	})
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	return s
}

func renameTo(svc *Service, s AuthSession, name string) func() error {
	return func() error {
		_, err := svc.UpdateProfile(context.Background(), s.User.ID, UpdateProfileCommand{Username: &name})
		return err
	}
}

func TestUpdateProfile_TwoUsersClaimOneName(t *testing.T) {
	h := identitytest.New(t)
	svc := accountService(h, &fakeNotifier{})
	for round := range 15 {
		a := registerAs(t, svc, fmt.Sprintf("a%d@example.com", round))
		b := registerAs(t, svc, fmt.Sprintf("b%d@example.com", round))
		name := fmt.Sprintf("wanted-%d", round)
		got := together(renameTo(svc, a, name), renameTo(svc, b, name))
		codes := errCode(got[0]) + "|" + errCode(got[1])
		if (got[0] == nil) == (got[1] == nil) || (codes != "|USERNAME_TAKEN" && codes != "USERNAME_TAKEN|") {
			t.Fatalf("round %d: %v / %v", round, got[0], got[1])
		}
	}
}

func TestUpdateProfile_ReleasedNameIsNeverClaimedByAnother(t *testing.T) {
	ctx := context.Background()
	h := identitytest.New(t)
	svc := accountService(h, &fakeNotifier{})
	for round := range 15 {
		a := registerAs(t, svc, fmt.Sprintf("a%d@example.com", round))
		b := registerAs(t, svc, fmt.Sprintf("b%d@example.com", round))
		held := fmt.Sprintf("held-%d", round)
		if err := renameTo(svc, a, held)(); err != nil {
			t.Fatal(err)
		}
		got := together(renameTo(svc, a, fmt.Sprintf("moved-%d", round)), renameTo(svc, b, held))
		if got[0] != nil || errCode(got[1]) != "USERNAME_TAKEN" {
			t.Fatalf("round %d: release %v, claim %v", round, got[0], got[1])
		}
		if user, err := h.Users.GetByID(ctx, b.User.ID); err != nil || user.Username == held {
			t.Fatalf("round %d: B holds %q, %v", round, user.Username, err)
		}
		// Its owner may take it back.
		if err := renameTo(svc, a, held)(); err != nil {
			t.Fatalf("round %d: take back: %v", round, err)
		}
	}
}

func TestConfirmEmailChange_ParallelAndTaken(t *testing.T) {
	ctx := context.Background()
	h := identitytest.New(t)
	mail := &fakeNotifier{}
	svc := accountService(h, mail)
	request := func(s AuthSession, address string) string {
		t.Helper()
		if _, err := svc.RequestEmailChange(ctx, s.User.ID, EmailChangeCommand{
			NewEmail: address, CurrentPassword: "super-secret-password",
		}); err != nil {
			t.Fatalf("request: %v", err)
		}
		return mail.sent[len(mail.sent)-1].code
	}
	for round := range 15 {
		s := registerAs(t, svc, fmt.Sprintf("old%d@example.com", round))
		address := fmt.Sprintf("new%d@example.com", round)
		code := request(s, address)
		confirm := func() error {
			user, err := svc.ConfirmEmailChange(ctx, s.User.ID, time.Now(), code, "vi")
			if err == nil && user.Email != address {
				return fmt.Errorf("email = %q", user.Email)
			}
			return err
		}
		for _, err := range together(confirm, confirm) {
			if err != nil {
				t.Fatalf("round %d: %v", round, err)
			}
		}
	}

	s := registerAs(t, svc, "first@example.com")
	code := request(s, "wanted@example.com")
	registerAs(t, svc, "wanted@example.com")
	_, err := svc.ConfirmEmailChange(ctx, s.User.ID, time.Now(), code, "vi")
	if errCode(err) != "EMAIL_TAKEN" {
		t.Fatalf("confirm a taken address = %v", err)
	}
	if user, err := h.Users.GetByID(ctx, s.User.ID); err != nil || user.Email != "first@example.com" {
		t.Fatalf("user = %+v, %v", user, err)
	}
}

// Two requests from one session: only one may restart the sessions.
func TestPasswordChange_Parallel(t *testing.T) {
	ctx := context.Background()
	h := identitytest.New(t)
	svc := accountService(h, &fakeNotifier{})
	s := registerAs(t, svc, "alex@example.com")
	issued := issuedAt(t, s.AccessToken)
	change := func() error {
		_, err := svc.ChangePassword(ctx, s.User.ID, ChangePasswordCommand{
			CurrentPassword: "super-secret-password", NewPassword: "another-password", TokenIssuedAt: issued,
		})
		return err
	}
	got := together(change, change)
	if (got[0] == nil) == (got[1] == nil) {
		t.Fatalf("want exactly one change: %v / %v", got[0], got[1])
	}
	for _, err := range got {
		if err != nil && errCode(err) != "CURRENT_PASSWORD_WRONG" && errCode(err) != "SESSION_INVALID" {
			t.Fatal(err)
		}
	}
}
