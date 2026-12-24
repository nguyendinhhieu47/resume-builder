package maintenance

import (
	"context"
	"errors"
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

func (c *cutoffStep) DeleteBefore(_ context.Context, t time.Time) (int64, error) {
	c.called, c.got = true, t
	return c.n, c.err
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
