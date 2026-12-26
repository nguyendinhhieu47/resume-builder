//go:build integration

package infra

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
)

func insertTestUser(t *testing.T, pool *pgxpool.Pool, name string) uuid.UUID {
	t.Helper()
	id := uuid.New()
	_, err := pool.Exec(context.Background(),
		`INSERT INTO users (id, email, username, password_hash, name) VALUES ($1, $2, $3, 'x', $4)`,
		id, name+"@example.test", name, name)
	if err != nil {
		t.Fatalf("insert user: %v", err)
	}
	return id
}

func insertTestAudit(t *testing.T, pool *pgxpool.Pool, userID uuid.UUID, tool string, at time.Time) {
	t.Helper()
	_, err := pool.Exec(context.Background(),
		`INSERT INTO agent_audit_logs (user_id, tool_name, status, created_at) VALUES ($1, $2, 'ok', $3)`,
		userID, tool, at)
	if err != nil {
		t.Fatalf("insert audit: %v", err)
	}
}

func TestListByUserSince_Integration(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	repo := NewPostgresAuditRepo(pool)

	alice := insertTestUser(t, pool, "alice")
	bob := insertTestUser(t, pool, "bob")
	base := time.Date(2026, 12, 18, 10, 0, 0, 0, time.UTC)

	// Insert out of order to prove the query sorts, not the insert order.
	insertTestAudit(t, pool, alice, "c", base.Add(3*time.Second+123456*time.Microsecond))
	insertTestAudit(t, pool, alice, "a", base)
	insertTestAudit(t, pool, alice, "b", base.Add(time.Second))
	insertTestAudit(t, pool, alice, "d", base.Add(5*time.Second))
	insertTestAudit(t, pool, bob, "bob-only", base.Add(2*time.Second))

	got, err := repo.ListByUserSince(ctx, alice, base, 10)
	if err != nil {
		t.Fatalf("ListByUserSince: %v", err)
	}
	var tools []string
	for _, l := range got {
		if l.UserID != alice {
			t.Fatalf("leaked another user's row: %+v", l)
		}
		tools = append(tools, l.ToolName)
	}
	if want := []string{"b", "c", "d"}; len(tools) != 3 || tools[0] != want[0] || tools[1] != want[1] || tools[2] != want[2] {
		t.Fatalf("tools = %v, want strictly-after-since ascending %v", tools, want)
	}

	// Microsecond-precision cursor round trip: strictly newer excludes the cursor row itself.
	next, err := repo.ListByUserSince(ctx, alice, got[1].CreatedAt, 10)
	if err != nil {
		t.Fatalf("ListByUserSince cursor: %v", err)
	}
	if len(next) != 1 || next[0].ToolName != "d" {
		t.Fatalf("expected only [d] after cursor, got %+v", next)
	}

	limited, err := repo.ListByUserSince(ctx, alice, base, 2)
	if err != nil {
		t.Fatalf("ListByUserSince limit: %v", err)
	}
	if len(limited) != 2 || limited[0].ToolName != "b" || limited[1].ToolName != "c" {
		t.Fatalf("limit 2 should return the two oldest newer rows, got %+v", limited)
	}
}

func TestCleanup_Integration(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	tokens, audits := NewPostgresTokenRepo(pool), NewPostgresAuditRepo(pool)
	user := insertTestUser(t, pool, "carol")
	now := time.Now().UTC()
	insertTestAudit(t, pool, user, "old", now.Add(-100*24*time.Hour))
	insertTestAudit(t, pool, user, "new", now)

	add := func(kind domain.TokenKind, hash string, end time.Time) {
		t.Helper()
		tok := domain.AgentToken{UserID: user, Kind: kind, Name: hash, TokenPrefix: "p", TokenHash: hash, Scopes: []string{domain.ScopeDocsRead}, ExpiresAt: &end}
		if kind == domain.KindPair {
			tok.HardExpiresAt = &end
		}
		if _, err := tokens.Create(ctx, tok); err != nil {
			t.Fatal(err)
		}
	}
	add(domain.KindPair, "ended long ago", now.Add(-100*24*time.Hour))
	add(domain.KindPair, "ended", now.Add(-time.Hour))
	add(domain.KindPair, "live", now.Add(time.Hour))
	add(domain.KindPAT, "expired token", now.Add(-100*24*time.Hour))

	cutoff := now.Add(-90 * 24 * time.Hour)
	if n, err := tokens.DeleteEndedPairings(ctx, cutoff); err != nil || n != 1 {
		t.Errorf("DeleteEndedPairings = %d, %v; want 1", n, err)
	}
	if n, err := audits.DeleteBefore(ctx, cutoff); err != nil || n != 1 {
		t.Errorf("DeleteBefore = %d, %v; want 1", n, err)
	}
	pairings, err := tokens.ListByUserAndKind(ctx, user, domain.KindPair)
	if err != nil || len(pairings) != 1 || pairings[0].Name != "live" {
		t.Errorf("pairings = %+v, %v; want the live one", pairings, err)
	}
	if pats, err := tokens.ListByUserAndKind(ctx, user, domain.KindPAT); err != nil || len(pats) != 1 {
		t.Errorf("tokens = %+v, %v; want the expired one kept", pats, err)
	}
}
