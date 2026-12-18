//go:build integration

package infra_test

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/infra"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
)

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
