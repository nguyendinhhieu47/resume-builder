//go:build integration

package pgtest_test

import (
	"context"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
)

func TestNew_MigratedAndIsolated(t *testing.T) {
	ctx := context.Background()
	a := pgtest.New(t)
	b := pgtest.New(t)

	var nameA, nameB string
	if err := a.QueryRow(ctx, "SELECT current_database()").Scan(&nameA); err != nil {
		t.Fatal(err)
	}
	if err := b.QueryRow(ctx, "SELECT current_database()").Scan(&nameB); err != nil {
		t.Fatal(err)
	}
	if nameA == nameB {
		t.Fatalf("both pools use database %q, want a fresh one per call", nameA)
	}

	if _, err := a.Exec(ctx,
		`INSERT INTO users (email, username, password_hash, name) VALUES ('a@example.com', 'alice', 'x', 'Alice')`); err != nil {
		t.Fatalf("insert into migrated schema: %v", err)
	}
	var n int
	if err := b.QueryRow(ctx, "SELECT count(*) FROM users").Scan(&n); err != nil {
		t.Fatal(err)
	}
	if n != 0 {
		t.Fatalf("users in second database = %d, want 0", n)
	}
}
