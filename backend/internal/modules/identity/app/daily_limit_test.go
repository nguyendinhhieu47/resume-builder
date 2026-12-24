package app

import (
	"bytes"
	"context"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type memCodeCounter map[time.Time]int

func (c memCodeCounter) Add(_ context.Context, day time.Time) (int, error) {
	c[day]++
	return c[day], nil
}

func (c memCodeCounter) Total(_ context.Context, day time.Time) (int, error) { return c[day], nil }

// limitedFixture is one with a daily limit, at a fixed time of day.
func limitedFixture(limit int) (*changeFixture, memCodeCounter) {
	f, counter := newChangeFixture(), memCodeCounter{}
	f.now = time.Date(2026, 12, 25, 21, 30, 0, 0, time.UTC)
	f.svc.WithDailyCodeLimit(counter, limit)
	return f, counter
}

func (f *changeFixture) registerAddress(t *testing.T, email string) AuthSession {
	t.Helper()
	s, err := f.svc.Register(context.Background(), RegisterCommand{Name: "An Nguyen", Email: email, Password: "old-password"})
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	return s
}

func wantDailyLimit(t *testing.T, err error, retryAfter time.Duration) {
	t.Helper()
	wantCode(t, err, "EMAIL_DAILY_LIMIT", map[string]any{"retryAfterSeconds": int(retryAfter / time.Second)})
	if !errs.IsKind(err, errs.KindUnavailable) {
		t.Fatalf("kind = %v: it is not the person who pressed too often", err)
	}
}

func TestDailyCodeLimit(t *testing.T) {
	ctx := context.Background()
	var logs bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&logs, nil)))
	defer slog.SetDefault(previous)

	f, counter := limitedFixture(3)
	today := domain.CodeDay(f.now)
	permits := 0
	permit := func() error { permits++; return nil }

	// One count for the three kinds.
	a := f.registerAddress(t, "a@example.com")
	f.now = f.now.Add(domain.CodeCooldown)
	if err := f.svc.SendVerification(ctx, a.User.ID, "vi"); err != nil {
		t.Fatal(err)
	}
	if err := f.requestChange(a.User.ID, "new@example.com", "old-password"); err != nil {
		t.Fatal(err)
	}
	changeCode := f.lastCode()
	if counter[today] != 3 {
		t.Fatalf("counted %d, want 3", counter[today])
	}

	// Registration goes on without the email.
	b := f.registerAddress(t, "b@example.com")
	if b.VerificationSent || b.RefreshToken == "" {
		t.Fatalf("session = %+v, want one without a sent code", b)
	}
	f.now = f.now.Add(domain.CodeCooldown)
	left := today.Add(24 * time.Hour).Sub(f.now)
	wantDailyLimit(t, f.svc.CheckVerificationSend(ctx, b.User.ID), left)
	wantDailyLimit(t, f.svc.SendVerification(ctx, b.User.ID, "vi"), left)
	wantDailyLimit(t, f.svc.ResendEmailChange(ctx, a.User.ID, "vi", permit), left)
	_, err := f.svc.RequestEmailChange(ctx, b.User.ID, EmailChangeCommand{NewEmail: "c@example.com", CurrentPassword: "old-password", Permit: permit})
	wantDailyLimit(t, err, left)
	if permits != 0 {
		t.Fatal("a press nobody can answer must not use up the person's own limit")
	}

	// Reset codes and notices go on, and do not count.
	sent := len(f.notifier.sent)
	f.forgot(t, "b@example.com")
	if len(f.notifier.sent) != sent+1 {
		t.Fatal("a reset code was stopped")
	}
	if err := f.reset("b@example.com", f.lastCode(), "new-password"); err != nil {
		t.Fatal(err)
	}
	// The change code that did go out still works, and its notice too.
	if _, err := f.confirmChange(a.User.ID, changeCode); err != nil {
		t.Fatalf("the code sent before = %v", err)
	}
	if len(f.notifier.notices) != 1 {
		t.Fatalf("notices = %+v", f.notifier.notices)
	}

	out := logs.String()
	if strings.Count(out, "level=WARN") != 1 || !strings.Contains(out, "limit=3") || strings.Contains(out, "example.com") {
		t.Fatalf("want one warning without addresses, got %s", out)
	}

	// Days are UTC.
	f.now = today.Add(24 * time.Hour)
	if !f.registerAddress(t, "d@example.com").VerificationSent {
		t.Fatal("a new day starts a new count")
	}
}

func TestDailyCodeLimit_ARefusedRequestDoesNotCount(t *testing.T) {
	f, counter := limitedFixture(10)
	s := f.registerAddress(t, "a@example.com")
	rollbacks := f.uow.rollbacks
	wantCode(t, f.svc.SendVerification(context.Background(), s.User.ID, "vi"), "CODE_COOLDOWN", nil)
	if n := counter[domain.CodeDay(f.now)]; n != 1 || f.uow.rollbacks != rollbacks+1 {
		t.Fatalf("counted %d, want 1", n)
	}
}
