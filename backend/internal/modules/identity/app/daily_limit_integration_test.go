//go:build integration

package app

import (
	"context"
	"fmt"
	"sync/atomic"
	"testing"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/wiring/identitytest"
)

// countingNotifier may be used by several requests at once.
type countingNotifier struct{ codes atomic.Int64 }

func (*countingNotifier) Enabled() bool { return true }
func (n *countingNotifier) SendCode(context.Context, string, domain.ChallengePurpose, string, string) error {
	n.codes.Add(1)
	return nil
}
func (*countingNotifier) SendNotice(context.Context, string, domain.NoticeKind, string) error {
	return nil
}

// noonToday keeps a test within one UTC day.
func noonToday() time.Time { return domain.CodeDay(time.Now()).Add(12 * time.Hour) }

func TestDailyCodeLimit_ExactUnderParallelRequests(t *testing.T) {
	ctx := context.Background()
	h := identitytest.New(t)
	const limit, people = 7, 12
	mail := &countingNotifier{}
	svc := NewService(Deps{UoW: h.UoW, Users: h.Users, Tokens: h.Tokens, Hasher: h.Hasher, Issuer: h.Issuer, Usernames: h.Usernames, GuestData: noGuestWork{}}).
		WithEmail(h.Challenges, h.Codes, mail)
	sessions := make([]AuthSession, people)
	for i := range sessions {
		sessions[i] = registerAs(t, svc, fmt.Sprintf("p%d@example.com", i))
		// Past the cooldown of the registration's own code.
		if err := h.Challenges.DeletePurpose(ctx, sessions[i].User.ID, domain.PurposeVerifyEmail); err != nil {
			t.Fatal(err)
		}
	}
	mail.codes.Store(0)
	svc.now = noonToday
	svc.WithDailyCodeLimit(h.CodeCount, limit)

	// Everybody presses twice at the same moment: one press of each is a cooldown.
	var fns []func() error
	for _, s := range sessions {
		press := func() error { return svc.SendVerification(ctx, s.User.ID, "vi") }
		fns = append(fns, press, press)
	}
	sent := 0
	for i, err := range together(fns...) {
		switch errCode(err) {
		case "":
			if err != nil {
				t.Fatalf("press %d: %v", i, err)
			}
			sent++
		case "CODE_COOLDOWN", "EMAIL_DAILY_LIMIT":
		default:
			t.Fatalf("press %d: %v", i, err)
		}
	}
	total, err := h.CodeCount.Total(ctx, domain.CodeDay(noonToday()))
	if err != nil {
		t.Fatal(err)
	}
	if sent != limit || mail.codes.Load() != limit || total != limit {
		t.Fatalf("answered %d, sent %d, counted %d; want %d each", sent, mail.codes.Load(), total, limit)
	}
	stored := 0
	for _, s := range sessions {
		if _, err := h.Challenges.Get(ctx, s.User.ID, domain.PurposeVerifyEmail); err == nil {
			stored++
		}
	}
	if stored != limit {
		t.Fatalf("%d codes stored, want %d: a refused press must leave no cooldown", stored, limit)
	}
}

// Over the limit the earlier code stays as it was, so it can still be entered.
func TestDailyCodeLimit_KeepsTheEarlierCode(t *testing.T) {
	ctx := context.Background()
	h := identitytest.New(t)
	mail := &fakeNotifier{}
	svc := accountService(h, mail).WithDailyCodeLimit(h.CodeCount, 1)
	svc.now = noonToday
	s := registerAs(t, svc, "a@example.com")
	svc.now = func() time.Time { return noonToday().Add(domain.CodeCooldown) }
	if err := svc.SendVerification(ctx, s.User.ID, "vi"); errCode(err) != "EMAIL_DAILY_LIMIT" {
		t.Fatalf("second email = %v", err)
	}
	if _, err := svc.ConfirmEmail(ctx, s.User.ID, mail.sent[0].code); err != nil {
		t.Fatalf("confirm with the first code = %v", err)
	}
}
