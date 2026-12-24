package app

import (
	"context"
	"slices"
	"testing"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
)

func TestCancelEmailChange_KeepsTheWait(t *testing.T) {
	ctx := context.Background()
	f := newChangeFixture()
	s := f.confirmed(t)
	if err := f.requestChange(s.User.ID, "new@example.com", "old-password"); err != nil {
		t.Fatal(err)
	}
	cancelled := f.lastCode()
	sent := len(f.notifier.sent)
	if err := f.svc.CancelEmailChange(ctx, s.User.ID); err != nil {
		t.Fatal(err)
	}
	requests, err := f.svc.EmailRequests(ctx, f.users.byID[s.User.ID])
	if err != nil || requests.PendingEmail != "" || !requests.ResendAvailableAt.IsZero() {
		t.Fatalf("a cancelled change must not show: %+v, %v", requests, err)
	}
	wantCode(t, f.requestChange(s.User.ID, "other@example.com", "old-password"), "CODE_COOLDOWN", nil)
	wantCode(t, f.svc.ResendEmailChange(ctx, s.User.ID, "vi", nil), "CODE_EXPIRED", nil)
	_, err = f.confirmChange(s.User.ID, cancelled)
	wantCode(t, err, "CODE_EXPIRED", nil)
	if len(f.notifier.sent) != sent || f.users.byID[s.User.ID].Email != "an@example.com" {
		t.Fatal("nothing must be sent or changed")
	}

	f.now = f.now.Add(domain.CodeCooldown)
	if err := f.requestChange(s.User.ID, "other@example.com", "old-password"); err != nil {
		t.Fatalf("after the wait: %v", err)
	}
	_, err = f.confirmChange(s.User.ID, cancelled)
	wantCode(t, err, "CODE_INVALID", map[string]any{"attemptsLeft": 4})
}

// fixedSuffixes hands out the given suffixes in turn, then repeats the last.
func fixedSuffixes(suffixes ...string) func() string {
	return func() string {
		next := suffixes[0]
		if len(suffixes) > 1 {
			suffixes = suffixes[1:]
		}
		return next
	}
}

func TestGeneratedUsername_SkipsFormerNames(t *testing.T) {
	ctx := context.Background()
	for name, currentUser := range map[string]func(f *changeFixture) *uuid.UUID{
		"create": func(*changeFixture) *uuid.UUID { return nil },
		"upgrade": func(f *changeFixture) *uuid.UUID {
			id := f.guest(t)
			return &id
		},
	} {
		t.Run(name, func(t *testing.T) {
			f := newChangeFixture()
			f.names.released["an-aaaa"] = releasedName{userID: uuid.New(), at: f.now}
			f.svc.usernameSuffix = fixedSuffixes("aaaa", "bbbb")
			s, err := f.svc.Register(ctx, RegisterCommand{
				Name: "An Nguyen", Email: "an@example.com", Password: "old-password", CurrentUserID: currentUser(f),
			})
			if err != nil || s.User.Username != "an-bbbb" || f.users.byID[s.User.ID].Username != "an-bbbb" {
				t.Fatalf("register = %q, %v", s.User.Username, err)
			}
			if !slices.Equal(f.names.locked, []string{"an-aaaa", "an-bbbb"}) {
				t.Fatalf("locked = %v", f.names.locked)
			}
		})
	}
}

func TestGeneratedUsername_GivesUp(t *testing.T) {
	f := newChangeFixture()
	f.names.released["an-aaaa"] = releasedName{userID: uuid.New(), at: f.now}
	f.svc.usernameSuffix = fixedSuffixes("aaaa")
	_, err := f.svc.Register(context.Background(), RegisterCommand{
		Name: "An Nguyen", Email: "an@example.com", Password: "old-password",
	})
	if err == nil || len(f.users.byID) != 0 || len(f.names.locked) != maxUsernameTries {
		t.Fatalf("err = %v, %d users, %d tries", err, len(f.users.byID), len(f.names.locked))
	}
}

// Leaving a name already released is not a new release, even at the limit.
func TestUpdateProfile_AlreadyReleasedNamesAtTheLimit(t *testing.T) {
	f := newChangeFixture()
	s := f.register(t)
	initial := s.User.Username
	// initial, name-b and name-c are three released names from the third change on.
	for _, name := range []string{"name-b", "name-c", initial, "name-b", "name-c", "name-e"} {
		if err := f.rename(s.User.ID, name); err != nil {
			t.Fatalf("to %s: %v", name, err)
		}
	}
	// name-e was never released: leaving it would be the fourth.
	wantCode(t, f.rename(s.User.ID, "name-b"), "USERNAME_CHANGE_LIMIT", nil)
}

// movedBeforeLock changes the address between the first read and the lock.
type movedBeforeLock struct{ *memUserRepo }

func (r movedBeforeLock) GetByIDForUpdate(ctx context.Context, id uuid.UUID) (domain.User, error) {
	u, err := r.memUserRepo.GetByIDForUpdate(ctx, id)
	u.Email = "moved@example.com"
	return u, err
}

func TestDeleteAccount_NoticeGoesToTheAddressAtDeletion(t *testing.T) {
	f := newChangeFixture()
	s := f.register(t)
	f.svc.users = movedBeforeLock{f.users}
	if err := f.svc.DeleteAccount(context.Background(), s.User.ID, DeleteAccountCommand{
		CurrentPassword: "old-password", TokenIssuedAt: f.now,
	}); err != nil {
		t.Fatal(err)
	}
	if len(f.notifier.notices) != 1 || f.notifier.notices[0].to != "moved@example.com" {
		t.Fatalf("notices = %+v", f.notifier.notices)
	}
}
