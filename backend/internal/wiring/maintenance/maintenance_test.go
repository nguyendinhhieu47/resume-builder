package maintenance

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"
)

type fakeStep struct {
	n      int64
	err    error
	called bool
}

type guests struct{ fakeStep }

func (g *guests) CleanupInactiveGuests(_ context.Context, d time.Duration) (int64, error) {
	g.called = true
	if d != 90*24*time.Hour {
		return 0, errors.New("unexpected guest window")
	}
	return g.n, g.err
}

// cutoffStep satisfies the cutoff-based dependencies.
type cutoffStep struct {
	fakeStep
	got time.Time
}

func (c *cutoffStep) DeleteExpired(_ context.Context, t time.Time) (int64, error) {
	c.called, c.got = true, t
	return c.n, c.err
}

func (c *cutoffStep) DeleteOlderThan(_ context.Context, t time.Time) (int64, error) {
	c.called, c.got = true, t
	return c.n, c.err
}

func (c *cutoffStep) DeleteEndedPairings(ctx context.Context, t time.Time) (int64, error) {
	return c.DeleteExpired(ctx, t)
}

func (c *cutoffStep) DeleteTrashedBefore(ctx context.Context, t time.Time) (int64, error) {
	return c.DeleteExpired(ctx, t)
}

func (c *cutoffStep) DeleteBefore(_ context.Context, t time.Time) (int64, error) {
	c.called, c.got = true, t
	return c.n, c.err
}

// credits is billing's part. Each step returns its own number, or err.
type credits struct {
	err   error
	calls []string
}

func (c *credits) step(name string, n int) (int, error) {
	c.calls = append(c.calls, name)
	return n, c.err
}

func (c *credits) ReleaseStale(context.Context, time.Time) (int64, error) {
	n, err := c.step("stale", 6)
	return int64(n), err
}
func (c *credits) Reconcile(context.Context, time.Time) (int, error) { return c.step("reconcile", 7) }
func (c *credits) NotifyAttention(context.Context) (int, error)      { return c.step("notify", 8) }
func (c *credits) AlertBudget(context.Context, time.Time) error {
	_, err := c.step("budget", 0)
	return err
}

// Recovered transfers may need a mail, so that step comes after them.
func TestRun_Credits(t *testing.T) {
	want := []string{"stale", "reconcile", "notify", "budget"}
	c := &credits{}
	rep, err := Run(context.Background(), Deps{Credits: c}, time.Now())
	if err != nil || rep != (Report{StaleHoldsReturned: 6, TransfersRecovered: 7, AttentionMailsSent: 8}) || !slices.Equal(c.calls, want) {
		t.Fatalf("report = %+v, %v, calls %v", rep, err, c.calls)
	}

	// Each step runs although all fail, and what they managed is still reported.
	c = &credits{err: errors.New("down")}
	codes := &cutoffStep{fakeStep: fakeStep{err: errors.New("codes")}}
	rep, err = Run(context.Background(), Deps{EmailChallenges: codes, Credits: c}, time.Now())
	if err == nil || rep.TransfersRecovered != 7 || !slices.Equal(c.calls, want) {
		t.Fatalf("report = %+v, %v, calls %v", rep, err, c.calls)
	}
	for _, name := range []string{"email challenges", "stale holds", "bank transfers", "attention mails", "budget alert"} {
		if !strings.Contains(err.Error(), name) {
			t.Errorf("%q is missing in %v", name, err)
		}
	}
}

func TestRun_CallsAllSteps(t *testing.T) {
	now := time.Date(2026, 12, 18, 12, 0, 0, 0, time.UTC)
	g := &guests{fakeStep{n: 1}}
	rt := &cutoffStep{fakeStep: fakeStep{n: 2}}
	idem := &cutoffStep{fakeStep: fakeStep{n: 3}}
	rl := &cutoffStep{fakeStep: fakeStep{n: 4}}
	codes := &cutoffStep{fakeStep: fakeStep{n: 5}}

	rep, err := Run(context.Background(), Deps{Guests: g, RefreshTokens: rt, Idempotency: idem, RateLimits: rl, EmailChallenges: codes}, now)
	if err != nil {
		t.Fatalf("Run: %v", err)
	}
	if rep != (Report{GuestsDeleted: 1, RefreshTokensDeleted: 2, IdempotencyKeysDeleted: 3, RateLimitWindowsDeleted: 4, EmailChallengesDeleted: 5}) {
		t.Fatalf("report = %+v", rep)
	}
	if !rt.got.Equal(now) {
		t.Errorf("refresh cutoff = %v, want now", rt.got)
	}
	want := now.Add(-24 * time.Hour)
	if !idem.got.Equal(want) || !rl.got.Equal(want) || !codes.got.Equal(want) {
		t.Errorf("24h cutoffs = %v / %v / %v, want %v", idem.got, rl.got, codes.got, want)
	}
}

func TestRun_ContinuesAfterStepError(t *testing.T) {
	boom := errors.New("boom")
	g := &guests{fakeStep{err: boom}}
	rt := &cutoffStep{fakeStep: fakeStep{n: 2}}
	idem := &cutoffStep{fakeStep: fakeStep{err: errors.New("idem")}}
	rl := &cutoffStep{fakeStep: fakeStep{n: 4}}

	rep, err := Run(context.Background(), Deps{Guests: g, RefreshTokens: rt, Idempotency: idem, RateLimits: rl}, time.Now())
	if err == nil || !errors.Is(err, boom) {
		t.Fatalf("err = %v, want joined error containing boom", err)
	}
	if !rt.called || !idem.called || !rl.called {
		t.Fatal("later steps must still run after a failure")
	}
	if rep.RefreshTokensDeleted != 2 || rep.RateLimitWindowsDeleted != 4 {
		t.Fatalf("report = %+v", rep)
	}
}

func TestRun_EmptiesTheTrashAfter30Days(t *testing.T) {
	now := time.Date(2026, 12, 18, 12, 0, 0, 0, time.UTC)
	trash := &cutoffStep{fakeStep: fakeStep{n: 9}}
	rep, err := Run(context.Background(), Deps{Trash: trash}, now)
	if err != nil || rep != (Report{TrashedDocumentsDeleted: 9}) {
		t.Fatalf("Run = %+v, %v", rep, err)
	}
	if want := now.Add(-30 * 24 * time.Hour); !trash.got.Equal(want) {
		t.Errorf("cutoff = %v, want %v", trash.got, want)
	}
}

func TestRun_SkipsNilDependency(t *testing.T) {
	rl := &cutoffStep{fakeStep: fakeStep{n: 4}}
	rep, err := Run(context.Background(), Deps{RateLimits: rl}, time.Now())
	if err != nil {
		t.Fatalf("Run: %v", err)
	}
	if rep != (Report{RateLimitWindowsDeleted: 4}) {
		t.Fatalf("report = %+v", rep)
	}
}

type lateGuests struct{ seen *credits }

func (g lateGuests) CleanupInactiveGuests(context.Context, time.Duration) (int64, error) {
	g.seen.calls = append(g.seen.calls, "guests")
	return 0, nil
}

// Guests can take the whole run, so what people paid for must be done by then.
func TestRun_GuestsComeLast(t *testing.T) {
	c := &credits{}
	if _, err := Run(context.Background(), Deps{Guests: lateGuests{c}, Credits: c}, time.Now()); err != nil {
		t.Fatal(err)
	}
	if want := []string{"stale", "reconcile", "notify", "budget", "guests"}; !slices.Equal(c.calls, want) {
		t.Errorf("order = %v, want %v", c.calls, want)
	}
}
