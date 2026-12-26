//go:build integration

package infra_test

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/infra"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func insertUser(t *testing.T, pool *pgxpool.Pool, email, username string) uuid.UUID {
	t.Helper()
	var id uuid.UUID
	if err := pool.QueryRow(context.Background(),
		`INSERT INTO users (email, username, password_hash, name) VALUES ($1, $2, 'x', 'U') RETURNING id`,
		email, username,
	).Scan(&id); err != nil {
		t.Fatalf("insert user %s: %v", username, err)
	}
	return id
}

func createDoc(t *testing.T, repo *infra.PostgresDocumentRepo, userID uuid.UUID, slug string) domain.Document {
	t.Helper()
	doc, err := repo.Create(context.Background(), domain.Document{
		UserID: userID, DocType: domain.DocTypeResume, Title: slug, Slug: slug,
		TemplateID: "t", Status: domain.StatusDraft,
		DesignConfig: json.RawMessage(`{}`), Content: json.RawMessage(`{}`),
	})
	if err != nil {
		t.Fatalf("create doc %s: %v", slug, err)
	}
	return doc
}

func TestDocumentRepo_GetByIDScopedToOwner(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	owner := insertUser(t, pool, "owner@example.com", "owner")
	other := insertUser(t, pool, "other@example.com", "other")
	repo := infra.NewPostgresDocumentRepo(pool)
	doc := createDoc(t, repo, owner, "cv")

	got, err := repo.GetByID(ctx, owner, doc.ID)
	if err != nil || got.ID != doc.ID {
		t.Fatalf("owner GetByID = %v, %v; want doc %s", got.ID, err, doc.ID)
	}

	_, err = repo.GetByID(ctx, other, doc.ID)
	var appErr *errs.Error
	if !errors.As(err, &appErr) || appErr.Kind != errs.KindNotFound {
		t.Fatalf("other user GetByID err = %v; want NotFound", err)
	}
}

func TestDocumentRepo_ListActiveExcludesTrashed(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	owner := insertUser(t, pool, "owner@example.com", "owner")
	repo := infra.NewPostgresDocumentRepo(pool)
	keep := createDoc(t, repo, owner, "keep")
	trashed := createDoc(t, repo, owner, "trashed")
	if err := repo.SoftDelete(ctx, owner, trashed.ID); err != nil {
		t.Fatalf("soft delete: %v", err)
	}

	active, err := repo.ListByUser(ctx, owner, false)
	if err != nil {
		t.Fatalf("list active: %v", err)
	}
	if len(active) != 1 || active[0].ID != keep.ID {
		t.Fatalf("active = %d docs, want only %s", len(active), keep.ID)
	}
	summaries, err := repo.ListSummariesByUser(ctx, owner, false)
	if err != nil {
		t.Fatalf("list summaries: %v", err)
	}
	if len(summaries) != 1 || summaries[0].ID != keep.ID {
		t.Fatalf("active summaries = %d, want only %s", len(summaries), keep.ID)
	}
	trashSummaries, err := repo.ListSummariesByUser(ctx, owner, true)
	if err != nil || len(trashSummaries) != 1 || trashSummaries[0].ID != trashed.ID || trashSummaries[0].DeletedAt == nil {
		t.Fatalf("trash summaries = %v, %v; want only %s", trashSummaries, err, trashed.ID)
	}
	n, err := repo.CountActiveByUser(ctx, owner)
	if err != nil || n != 1 {
		t.Fatalf("CountActiveByUser = %d, %v; want 1", n, err)
	}
	trashList, err := repo.ListByUser(ctx, owner, true)
	if err != nil || len(trashList) != 1 || trashList[0].ID != trashed.ID {
		t.Fatalf("trash list = %v, %v; want only %s", trashList, err, trashed.ID)
	}
}

func TestDocumentRepo_DeleteTrashedBefore(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	owner := insertUser(t, pool, "owner@example.com", "owner")
	repo := infra.NewPostgresDocumentRepo(pool)
	kept := createDoc(t, repo, owner, "in-use")
	recent := createDoc(t, repo, owner, "recent")
	old := createDoc(t, repo, owner, "old")
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec(`UPDATE documents SET deleted_at = NOW() - INTERVAL '29 days' WHERE id = $1`, recent.ID)
	exec(`UPDATE documents SET deleted_at = NOW() - INTERVAL '31 days' WHERE id = $1`, old.ID)
	// A document in use is kept, however old it is; so is what was made from the old one.
	exec(`UPDATE documents SET updated_at = NOW() - INTERVAL '400 days', linked_resume_id = $2 WHERE id = $1`, kept.ID, old.ID)
	exec(`INSERT INTO document_versions (document_id, template_id) VALUES ($1, 't')`, old.ID)
	exec(`INSERT INTO job_applications (user_id, company, position, resume_id) VALUES ($1, 'C', 'P', $2)`, owner, old.ID)

	n, err := repo.DeleteTrashedBefore(ctx, time.Now().Add(-30*24*time.Hour))
	if err != nil || n != 1 {
		t.Fatalf("DeleteTrashedBefore = %d, %v; want 1", n, err)
	}
	for _, id := range []uuid.UUID{kept.ID, recent.ID} {
		if _, err := repo.GetByID(ctx, owner, id); err != nil {
			t.Errorf("document %s is gone: %v", id, err)
		}
	}
	var docs, versions, applications int
	if err := pool.QueryRow(ctx, `SELECT (SELECT COUNT(*) FROM documents), (SELECT COUNT(*) FROM document_versions),
		(SELECT COUNT(*) FROM job_applications WHERE resume_id IS NULL)`).Scan(&docs, &versions, &applications); err != nil {
		t.Fatal(err)
	}
	if docs != 2 || versions != 0 || applications != 1 {
		t.Errorf("documents, versions, applications = %d, %d, %d; want 2, 0, 1", docs, versions, applications)
	}
}

func TestPrune_KeepsNewest(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)

	var userID uuid.UUID
	if err := pool.QueryRow(ctx,
		`INSERT INTO users (email, username, password_hash, name) VALUES ('p@example.com', 'pruner', 'x', 'P') RETURNING id`,
	).Scan(&userID); err != nil {
		t.Fatalf("insert user: %v", err)
	}
	docs := infra.NewPostgresDocumentRepo(pool)
	doc, err := docs.Create(ctx, domain.Document{
		UserID: userID, DocType: domain.DocTypeResume, Title: "CV", Slug: "cv",
		TemplateID: "t", Status: domain.StatusDraft,
		DesignConfig: json.RawMessage(`{}`), Content: json.RawMessage(`{}`),
	})
	if err != nil {
		t.Fatalf("create doc: %v", err)
	}

	// Distinct, strictly increasing created_at so "oldest" is unambiguous.
	for i := 1; i <= 55; i++ {
		if _, err := pool.Exec(ctx,
			`INSERT INTO document_versions (document_id, label, template_id, design_config, content, created_at)
			 VALUES ($1, $2, 't', '{}', '{}', NOW() + make_interval(secs => $3))`,
			doc.ID, "v", float64(i)); err != nil {
			t.Fatalf("insert version %d: %v", i, err)
		}
	}
	// Label the oldest five so we can assert which ones disappear.
	if _, err := pool.Exec(ctx,
		`UPDATE document_versions SET label = 'old' WHERE id IN (
		   SELECT id FROM document_versions WHERE document_id = $1 ORDER BY created_at ASC LIMIT 5)`, doc.ID); err != nil {
		t.Fatalf("label oldest: %v", err)
	}

	versions := infra.NewPostgresVersionRepo(pool)
	removed, err := versions.Prune(ctx, doc.ID, 50)
	if err != nil {
		t.Fatalf("prune: %v", err)
	}
	if removed != 5 {
		t.Fatalf("removed = %d, want 5", removed)
	}
	var total, old int
	if err := pool.QueryRow(ctx,
		`SELECT count(*), count(*) FILTER (WHERE label = 'old') FROM document_versions WHERE document_id = $1`, doc.ID,
	).Scan(&total, &old); err != nil {
		t.Fatal(err)
	}
	if total != 50 || old != 0 {
		t.Fatalf("total=%d old=%d, want 50 and 0 (oldest five gone)", total, old)
	}

	again, err := versions.Prune(ctx, doc.ID, 50)
	if err != nil || again != 0 {
		t.Fatalf("second prune = %d, %v; want 0, nil", again, err)
	}
}

// A guest's documents move to the account they sign in to. The new owner's name
// must not make one public, whether or not its slug is taken there.
func TestDocumentRepo_TransferKeepsDocumentsPrivate(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	guest := insertUser(t, pool, "guest@example.com", "guest-1")
	owner := insertUser(t, pool, "owner@example.com", "owner")
	repo := infra.NewPostgresDocumentRepo(pool)
	taken := createDoc(t, repo, owner, "cv")
	moved := []domain.Document{createDoc(t, repo, guest, "cv"), createDoc(t, repo, guest, "letter")}
	if _, err := pool.Exec(ctx, "UPDATE documents SET is_public = TRUE WHERE id = $1", taken.ID); err != nil {
		t.Fatal(err)
	}

	if err := repo.TransferOwnership(ctx, guest, owner); err != nil {
		t.Fatal(err)
	}
	for _, doc := range moved {
		got, err := repo.GetByID(ctx, owner, doc.ID)
		if err != nil || got.IsPublic || got.HasSharePassword() {
			t.Fatalf("%s after the transfer = public %v, %v", doc.Slug, got.IsPublic, err)
		}
		public, err := repo.GetPublicBySlug(ctx, "owner", got.Slug)
		if err == nil {
			t.Fatalf("%s is served to the public: %v", got.Slug, public.ID)
		}
	}
	if got, err := repo.GetPublicBySlug(ctx, "owner", "cv"); err != nil || got.ID != taken.ID {
		t.Fatalf("the owner's own link = %v, %v", got.ID, err)
	}
}
