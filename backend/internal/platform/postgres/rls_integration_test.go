//go:build integration

package postgres_test

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
	"github.com/nguyendinhhieu47/resume-builder/backend/migrations"
)

// userRows are the ids of one user's row in every user-scoped table.
type userRows struct {
	user, doc, version, app, token, audit uuid.UUID
}

// seedUser inserts a user plus one row in every user-scoped table, as the
// table owner (no role switch), the way system paths write.
func seedUser(t *testing.T, pool *pgxpool.Pool, name string) userRows {
	t.Helper()
	ctx := context.Background()
	var r userRows
	steps := []struct {
		sql  string
		args func() []any
		dst  *uuid.UUID
	}{
		{`INSERT INTO users (email, username, password_hash, name) VALUES ($1, $2, 'x', $2) RETURNING id`,
			func() []any { return []any{name + "@example.com", name} }, &r.user},
		{`INSERT INTO documents (user_id, title, slug) VALUES ($1, 'CV', 'cv') RETURNING id`,
			func() []any { return []any{r.user} }, &r.doc},
		{`INSERT INTO document_versions (document_id, template_id) VALUES ($1, 't') RETURNING id`,
			func() []any { return []any{r.doc} }, &r.version},
		{`INSERT INTO job_applications (user_id, company, position) VALUES ($1, 'Acme', 'Dev') RETURNING id`,
			func() []any { return []any{r.user} }, &r.app},
		{`INSERT INTO agent_tokens (user_id, kind, name, token_prefix, token_hash) VALUES ($1, 'pat', 'n', 'p', $2) RETURNING id`,
			func() []any { return []any{r.user, "hash-" + name} }, &r.token},
		{`INSERT INTO agent_audit_logs (user_id, token_id, tool_name, status) VALUES ($1, $2, 'get_document', 'ok') RETURNING id`,
			func() []any { return []any{r.user, r.token} }, &r.audit},
	}
	for _, s := range steps {
		if err := pool.QueryRow(ctx, s.sql, s.args()...).Scan(s.dst); err != nil {
			t.Fatalf("seed %s: %q: %v", name, s.sql, err)
		}
	}
	return r
}

// userScopedTables maps every table the scoped role may touch to the id
// column that the seeded rows are looked up by.
var userScopedTables = []string{"users", "documents", "document_versions", "job_applications", "agent_tokens", "agent_audit_logs"}

func idsOf(r userRows) map[string]uuid.UUID {
	return map[string]uuid.UUID{
		"users": r.user, "documents": r.doc, "document_versions": r.version,
		"job_applications": r.app, "agent_tokens": r.token, "agent_audit_logs": r.audit,
	}
}

// simpleProtocolPool opens a second pool on the same database in the
// simple-protocol mode used behind the Supabase transaction pooler.
func simpleProtocolPool(t *testing.T, pool *pgxpool.Pool) *pgxpool.Pool {
	t.Helper()
	cfg := pool.Config()
	cfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol
	p, err := pgxpool.NewWithConfig(context.Background(), cfg)
	if err != nil {
		t.Fatalf("open simple-protocol pool: %v", err)
	}
	t.Cleanup(p.Close)
	return p
}

func TestRLS_HidesOtherUsersRows(t *testing.T) {
	base := pgtest.New(t)
	alice := seedUser(t, base, "alice")
	bob := seedUser(t, base, "bob")

	for name, pool := range map[string]*pgxpool.Pool{
		"extended protocol": base,
		"simple protocol":   simpleProtocolPool(t, base),
	} {
		t.Run(name, func(t *testing.T) {
			ctx := context.Background()
			tm := postgres.NewTxManager(pool)
			err := tm.WithinUserTransaction(ctx, alice.user, func(txCtx context.Context) error {
				db := postgres.Executor(txCtx, pool)
				var role string
				if err := db.QueryRow(txCtx, "SELECT current_user").Scan(&role); err != nil {
					return err
				}
				if role != "ezcv_user_scope" {
					t.Errorf("current_user = %q, want ezcv_user_scope", role)
				}
				for _, table := range userScopedTables {
					ids := make([]uuid.UUID, 0)
					rows, err := db.Query(txCtx, "SELECT id FROM "+table) //nolint:gosec // table names come from the fixed list above
					if err != nil {
						return fmt.Errorf("select %s: %w", table, err)
					}
					for rows.Next() {
						var id uuid.UUID
						if err := rows.Scan(&id); err != nil {
							rows.Close()
							return err
						}
						ids = append(ids, id)
					}
					rows.Close()
					if err := rows.Err(); err != nil {
						return fmt.Errorf("select %s: %w", table, err)
					}
					if len(ids) != 1 || ids[0] != idsOf(alice)[table] {
						t.Errorf("%s visible to alice = %v, want only her row %s", table, ids, idsOf(alice)[table])
					}
				}
				for _, table := range userScopedTables {
					tag, err := db.Exec(txCtx, "DELETE FROM "+table+" WHERE id = $1", idsOf(bob)[table])
					if err != nil {
						return fmt.Errorf("delete bob's %s: %w", table, err)
					}
					if tag.RowsAffected() != 0 {
						t.Errorf("alice deleted %d of bob's %s rows, want 0", tag.RowsAffected(), table)
					}
				}
				tag, err := db.Exec(txCtx, "UPDATE documents SET title = 'pwned' WHERE id = $1", bob.doc)
				if err != nil {
					return fmt.Errorf("update bob's document: %w", err)
				}
				if tag.RowsAffected() != 0 {
					t.Errorf("alice updated %d of bob's documents, want 0", tag.RowsAffected())
				}
				return nil
			})
			if err != nil {
				t.Fatalf("WithinUserTransaction: %v", err)
			}
		})
	}

	// Bob's rows are all still there for the owner.
	for _, table := range userScopedTables {
		var n int
		if err := base.QueryRow(context.Background(), "SELECT count(*) FROM "+table+" WHERE id = $1", idsOf(bob)[table]).Scan(&n); err != nil { //nolint:gosec // fixed table list
			t.Fatal(err)
		}
		if n != 1 {
			t.Errorf("bob's %s row count = %d after alice's scoped writes, want 1", table, n)
		}
	}
}

func TestRLS_BlocksCrossUserInsert(t *testing.T) {
	pool := pgtest.New(t)
	tm := postgres.NewTxManager(pool)
	alice := seedUser(t, pool, "alice")
	bob := seedUser(t, pool, "bob")

	cases := map[string]struct {
		sql  string
		args []any
	}{
		"document for bob":          {`INSERT INTO documents (user_id, title, slug) VALUES ($1, 'x', 'x')`, []any{bob.user}},
		"version of bob's document": {`INSERT INTO document_versions (document_id, template_id) VALUES ($1, 't')`, []any{bob.doc}},
		"application for bob":       {`INSERT INTO job_applications (user_id, company, position) VALUES ($1, 'a', 'b')`, []any{bob.user}},
		"token for bob":             {`INSERT INTO agent_tokens (user_id, kind, name, token_prefix, token_hash) VALUES ($1, 'pat', 'n', 'p', 'h2')`, []any{bob.user}},
		"audit log for bob":         {`INSERT INTO agent_audit_logs (user_id, tool_name, status) VALUES ($1, 't', 'ok')`, []any{bob.user}},
		"user row":                  {`INSERT INTO users (email, username, password_hash, name) VALUES ('m@example.com', 'mallory', 'x', 'M')`, nil},
		"move own document to bob":  {`UPDATE documents SET user_id = $1, slug = 'moved' WHERE id = $2`, []any{bob.user, alice.doc}},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			ctx := context.Background()
			err := tm.WithinUserTransaction(ctx, alice.user, func(txCtx context.Context) error {
				_, err := postgres.Executor(txCtx, pool).Exec(txCtx, c.sql, c.args...)
				return err
			})
			var pgErr *pgconn.PgError
			if !errors.As(err, &pgErr) || pgErr.Code != "42501" {
				t.Fatalf("err = %v, want row-level security violation (42501)", err)
			}
		})
	}

	// Writing her own rows still works.
	err := tm.WithinUserTransaction(context.Background(), alice.user, func(txCtx context.Context) error {
		db := postgres.Executor(txCtx, pool)
		if _, err := db.Exec(txCtx, `INSERT INTO documents (user_id, title, slug) VALUES ($1, 'x', 'x2')`, alice.user); err != nil {
			return err
		}
		_, err := db.Exec(txCtx, `INSERT INTO document_versions (document_id, template_id) VALUES ($1, 't')`, alice.doc)
		return err
	})
	if err != nil {
		t.Fatalf("own insert under scope: %v", err)
	}
}

// TestRLS_SystemTablesNotGranted: tables written only by system paths are
// out of reach of the scoped role.
func TestRLS_SystemTablesNotGranted(t *testing.T) {
	pool := pgtest.New(t)
	tm := postgres.NewTxManager(pool)
	alice := seedUser(t, pool, "alice")

	for _, table := range []string{"refresh_tokens", "rate_limit_counters", "idempotency_keys", "email_challenges", "former_usernames"} {
		t.Run(table, func(t *testing.T) {
			ctx := context.Background()
			err := tm.WithinUserTransaction(ctx, alice.user, func(txCtx context.Context) error {
				_, err := postgres.Executor(txCtx, pool).Exec(txCtx, "SELECT 1 FROM "+table) //nolint:gosec // fixed table list
				return err
			})
			var pgErr *pgconn.PgError
			if !errors.As(err, &pgErr) || pgErr.Code != "42501" {
				t.Fatalf("err = %v, want permission denied (42501)", err)
			}
		})
	}
}

// TestRLS_SystemPathsUnaffected: the owner connection (no role switch) still
// sees and changes every user's rows, which is what identity, public share,
// guest merge, maintenance and token authentication rely on. The real
// repositories are exercised through cmd/ezcv's TestRLS_SystemPathsThroughRepos
// (platform packages may not import modules).
func TestRLS_SystemPathsUnaffected(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	alice := seedUser(t, pool, "alice")
	bob := seedUser(t, pool, "bob")

	for _, table := range userScopedTables {
		var n int
		if err := pool.QueryRow(ctx, "SELECT count(*) FROM "+table).Scan(&n); err != nil { //nolint:gosec // fixed table list
			t.Fatal(err)
		}
		if n != 2 {
			t.Errorf("owner sees %d %s rows, want 2", n, table)
		}
	}
	tm := postgres.NewTxManager(pool)
	err := tm.WithinTransaction(ctx, func(txCtx context.Context) error {
		_, err := postgres.Executor(txCtx, pool).Exec(txCtx, "UPDATE documents SET user_id = $1, slug = 'moved' WHERE id = $2", bob.user, alice.doc)
		return err
	})
	if err != nil {
		t.Fatalf("unscoped ownership transfer: %v", err)
	}
}

func TestWithinUserTransaction_Nesting(t *testing.T) {
	pool := pgtest.New(t)
	tm := postgres.NewTxManager(pool)
	alice := seedUser(t, pool, "alice")
	bob := seedUser(t, pool, "bob")
	ctx := context.Background()

	visibleDocs := func(txCtx context.Context) (int, error) {
		var n int
		err := postgres.Executor(txCtx, pool).QueryRow(txCtx, "SELECT count(*) FROM documents").Scan(&n)
		return n, err
	}

	t.Run("same user nests in a savepoint", func(t *testing.T) {
		err := tm.WithinUserTransaction(ctx, alice.user, func(outer context.Context) error {
			return tm.WithinUserTransaction(outer, alice.user, func(inner context.Context) error {
				n, err := visibleDocs(inner)
				if err == nil && n != 1 {
					t.Errorf("nested scope sees %d documents, want 1", n)
				}
				return err
			})
		})
		if err != nil {
			t.Fatal(err)
		}
	})

	t.Run("plain transaction nested in a user scope stays scoped", func(t *testing.T) {
		err := tm.WithinUserTransaction(ctx, alice.user, func(outer context.Context) error {
			return tm.WithinTransaction(outer, func(inner context.Context) error {
				n, err := visibleDocs(inner)
				if err == nil && n != 1 {
					t.Errorf("nested plain transaction sees %d documents, want 1", n)
				}
				return err
			})
		})
		if err != nil {
			t.Fatal(err)
		}
	})

	t.Run("different user is rejected", func(t *testing.T) {
		called := false
		err := tm.WithinUserTransaction(ctx, alice.user, func(outer context.Context) error {
			return tm.WithinUserTransaction(outer, bob.user, func(context.Context) error {
				called = true
				return nil
			})
		})
		if err == nil || called {
			t.Fatalf("nested scope for another user: err = %v, called = %v; want error, not called", err, called)
		}
	})

	t.Run("user scope inside an unscoped transaction is rejected", func(t *testing.T) {
		called := false
		err := tm.WithinTransaction(ctx, func(outer context.Context) error {
			return tm.WithinUserTransaction(outer, alice.user, func(context.Context) error {
				called = true
				return nil
			})
		})
		if err == nil || called {
			t.Fatalf("scope inside unscoped tx: err = %v, called = %v; want error, not called", err, called)
		}
	})

	t.Run("nil user is rejected", func(t *testing.T) {
		if err := tm.WithinUserTransaction(ctx, uuid.Nil, func(context.Context) error { return nil }); err == nil {
			t.Fatal("WithinUserTransaction(uuid.Nil) = nil, want error")
		}
	})

	t.Run("scope does not leak to the next use of the connection", func(t *testing.T) {
		cfg := pool.Config()
		cfg.MaxConns = 1
		one, err := pgxpool.NewWithConfig(ctx, cfg)
		if err != nil {
			t.Fatal(err)
		}
		defer one.Close()
		oneTM := postgres.NewTxManager(one)
		if err := oneTM.WithinUserTransaction(ctx, alice.user, func(context.Context) error { return nil }); err != nil {
			t.Fatal(err)
		}
		var role, setting string
		if err := one.QueryRow(ctx, "SELECT current_user, coalesce(current_setting('app.user_id', true), '')").Scan(&role, &setting); err != nil {
			t.Fatal(err)
		}
		if role == "ezcv_user_scope" || setting != "" {
			t.Fatalf("after commit: current_user = %q, app.user_id = %q; want owner and empty", role, setting)
		}
	})
}

// TestRLS_MigratesAsNonSuperuserOwner runs the migrations as a non-superuser
// CREATEROLE + BYPASSRLS owner, the shape of Supabase's postgres role, and
// checks the migrated owner can switch to the scoped role.
func TestRLS_MigratesAsNonSuperuserOwner(t *testing.T) {
	ctx := context.Background()
	super := pgtest.NewEmpty(t) // superuser pool, only used to create the owner and its database
	suffix := uuid.NewString()[:8]
	owner := "owner_" + suffix
	dbName := "owned_" + suffix

	exec := func(sql string) {
		t.Helper()
		if _, err := super.Exec(ctx, sql); err != nil {
			t.Fatalf("%s: %v", sql, err)
		}
	}
	exec("CREATE ROLE " + owner + " LOGIN CREATEROLE BYPASSRLS PASSWORD 'owner'")
	exec("CREATE DATABASE " + dbName + " OWNER " + owner)
	t.Cleanup(func() {
		_, _ = super.Exec(context.Background(), "DROP DATABASE IF EXISTS "+dbName+" WITH (FORCE)")
		if _, err := super.Exec(context.Background(), "DROP ROLE IF EXISTS "+owner); err != nil {
			t.Logf("drop role %s: %v", owner, err)
		}
	})
	// The scoped role is cluster-wide. When an earlier test created it, give
	// the owner exactly what Postgres 16+ grants a CREATEROLE user on a role
	// it creates (ADMIN, no INHERIT, no SET), so the migration's own GRANT is
	// still what makes SET ROLE possible.
	var exists bool
	if err := super.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ezcv_user_scope')").Scan(&exists); err != nil {
		t.Fatal(err)
	}
	if exists {
		exec("GRANT ezcv_user_scope TO " + owner + " WITH ADMIN TRUE, INHERIT FALSE, SET FALSE")
	}

	cfg := super.Config().Copy()
	cfg.ConnConfig.User = owner
	cfg.ConnConfig.Password = "owner"
	cfg.ConnConfig.Database = dbName
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatalf("connect as %s: %v", owner, err)
	}
	defer pool.Close()
	db := stdlib.OpenDBFromPool(pool)
	defer func() { _ = db.Close() }()
	if err := migrations.Up(ctx, db); err != nil {
		t.Fatalf("migrate as %s: %v", owner, err)
	}

	alice := seedUser(t, pool, "alice")
	seedUser(t, pool, "bob")
	err = postgres.NewTxManager(pool).WithinUserTransaction(ctx, alice.user, func(txCtx context.Context) error {
		var n int
		if err := postgres.Executor(txCtx, pool).QueryRow(txCtx, "SELECT count(*) FROM documents").Scan(&n); err != nil {
			return err
		}
		if n != 1 {
			t.Errorf("scoped owner sees %d documents, want 1", n)
		}
		return nil
	})
	if err != nil {
		t.Fatalf("WithinUserTransaction as migrated owner: %v", err)
	}
}
