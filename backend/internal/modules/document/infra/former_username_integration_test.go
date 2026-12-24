//go:build integration

package infra_test

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/infra"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func TestDocumentRepo_CurrentUsernameForPublicDocument(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, query, args...); err != nil {
			t.Fatalf("%s: %v", query, err)
		}
	}
	release := func(name string, userID uuid.UUID) {
		t.Helper()
		exec(`INSERT INTO former_usernames (username, user_id, released_at) VALUES ($1, $2, now())`, name, userID)
	}
	repo := infra.NewPostgresDocumentRepo(pool)

	owner := insertUser(t, pool, "owner@example.com", "new-name")
	release("old-name", owner)
	release("older-name", owner)
	// Taken back: the row stays, the name is current again.
	release("new-name", owner)
	public := createDoc(t, repo, owner, "public")
	trashed := createDoc(t, repo, owner, "trashed")
	createDoc(t, repo, owner, "private")
	exec(`UPDATE documents SET is_public = TRUE WHERE id IN ($1, $2)`, public.ID, trashed.ID)
	if err := repo.SoftDelete(ctx, owner, trashed.ID); err != nil {
		t.Fatalf("soft delete: %v", err)
	}

	// A name someone holds now, although it is also listed as released.
	holder := insertUser(t, pool, "holder@example.com", "held-name")
	release("held-name", owner)
	createDoc(t, repo, holder, "other")

	for _, name := range []string{"old-name", "older-name"} {
		got, err := repo.CurrentUsernameForPublicDocument(ctx, name, "public")
		if err != nil || got != "new-name" {
			t.Fatalf("%s = %q, %v; want new-name", name, got, err)
		}
	}
	for _, tc := range []struct{ name, slug string }{
		{"old-name", "private"},
		{"old-name", "trashed"},
		{"old-name", "unknown"},
		{"nobody", "public"},
		{"new-name", "public"},
		{"held-name", "public"},
	} {
		got, err := repo.CurrentUsernameForPublicDocument(ctx, tc.name, tc.slug)
		if !errs.IsKind(err, errs.KindNotFound) || got != "" {
			t.Fatalf("%s/%s = %q, %v; want NotFound", tc.name, tc.slug, got, err)
		}
	}
}
