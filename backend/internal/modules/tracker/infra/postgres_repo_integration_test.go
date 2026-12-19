//go:build integration

package infra_test

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/infra"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
)

func TestApplicationRepo_CountByUser(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)

	ids := make(map[string]uuid.UUID)
	for _, name := range []string{"alice", "bob"} {
		var id uuid.UUID
		if err := pool.QueryRow(ctx,
			`INSERT INTO users (email, username, password_hash, name) VALUES ($1, $2, 'x', 'U') RETURNING id`,
			name+"@example.com", name,
		).Scan(&id); err != nil {
			t.Fatalf("insert user %s: %v", name, err)
		}
		ids[name] = id
	}

	repo := infra.NewPostgresApplicationRepo(pool)
	create := func(user uuid.UUID, company string) domain.JobApplication {
		t.Helper()
		app, err := domain.NewJobApplication(domain.NewApplicationParams{UserID: user, Company: company, Position: "Engineer"})
		if err != nil {
			t.Fatalf("new application: %v", err)
		}
		created, err := repo.Create(ctx, app)
		if err != nil {
			t.Fatalf("create application: %v", err)
		}
		return created
	}

	if n, err := repo.CountByUser(ctx, ids["alice"]); err != nil || n != 0 {
		t.Fatalf("empty count = %d, %v; want 0", n, err)
	}
	first := create(ids["alice"], "Acme")
	create(ids["alice"], "Globex")
	create(ids["bob"], "Initech")

	if n, err := repo.CountByUser(ctx, ids["alice"]); err != nil || n != 2 {
		t.Fatalf("alice count = %d, %v; want 2 (bob's application excluded)", n, err)
	}
	if n, err := repo.CountByUser(ctx, ids["bob"]); err != nil || n != 1 {
		t.Fatalf("bob count = %d, %v; want 1", n, err)
	}
	if err := repo.Delete(ctx, ids["alice"], first.ID); err != nil {
		t.Fatalf("delete: %v", err)
	}
	if n, err := repo.CountByUser(ctx, ids["alice"]); err != nil || n != 1 {
		t.Fatalf("alice count after delete = %d, %v; want 1", n, err)
	}
}
