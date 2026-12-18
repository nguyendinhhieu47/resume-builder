//go:build integration

package ratelimit_test

import (
	"context"
	"testing"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
)

func TestPGStore_CountsAcrossClients(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	a := ratelimit.NewPGStore(pool)
	b := ratelimit.NewPGStore(pool)
	p := ratelimit.Policy{Name: "login_ip", Limit: 2, Window: time.Hour}

	if !p.Permit(ctx, a, "1.2.3.4") {
		t.Fatal("hit 1 via store A should be allowed")
	}
	if !p.Permit(ctx, b, "1.2.3.4") {
		t.Fatal("hit 2 via store B should be allowed")
	}
	if p.Permit(ctx, a, "1.2.3.4") {
		t.Fatal("hit 3 should be blocked: both stores share one counter")
	}
}

func TestPGStore_DeleteBefore(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	s := ratelimit.NewPGStore(pool)
	now := time.Now()

	if _, err := s.Hit(ctx, "old", time.Minute, now.Add(-2*time.Hour)); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Hit(ctx, "new", time.Minute, now); err != nil {
		t.Fatal(err)
	}
	n, err := s.DeleteBefore(ctx, now.Add(-time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if n != 1 {
		t.Fatalf("deleted = %d, want 1", n)
	}
	var left int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM rate_limit_counters").Scan(&left); err != nil {
		t.Fatal(err)
	}
	if left != 1 {
		t.Fatalf("rows left = %d, want 1", left)
	}
}
