//go:build integration

package migrations_test

import (
	"bytes"
	"context"
	"database/sql"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
	"github.com/nguyendinhhieu47/resume-builder/backend/migrations"
)

// migrationFiles are the NNNN_name.sql files in this directory; latestVersion is the
// highest NNNN, so adding a migration never requires touching this test.
var migrationFiles, latestVersion = discoverMigrations()

func discoverMigrations() ([]string, int64) {
	files, err := filepath.Glob("[0-9][0-9][0-9][0-9]_*.sql")
	if err != nil || len(files) == 0 {
		panic("no migration files found")
	}
	var latest int64
	for _, f := range files {
		v, err := strconv.ParseInt(f[:4], 10, 64)
		if err != nil {
			panic(err)
		}
		latest = max(latest, v)
	}
	return files, latest
}

func openDB(t *testing.T, pool *pgxpool.Pool) *sql.DB {
	t.Helper()
	db := stdlib.OpenDBFromPool(pool)
	t.Cleanup(func() { _ = db.Close() })
	return db
}

func appliedVersion(t *testing.T, pool *pgxpool.Pool) int64 {
	t.Helper()
	var v int64
	if err := pool.QueryRow(context.Background(),
		"SELECT COALESCE(MAX(version_id), 0) FROM goose_db_version").Scan(&v); err != nil {
		t.Fatalf("read goose version: %v", err)
	}
	return v
}

func tableExists(t *testing.T, pool *pgxpool.Pool, name string) bool {
	t.Helper()
	var ok bool
	if err := pool.QueryRow(context.Background(),
		"SELECT to_regclass($1) IS NOT NULL", "public."+name).Scan(&ok); err != nil {
		t.Fatalf("look up table %s: %v", name, err)
	}
	return ok
}

func TestUpFreshDatabase(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.NewEmpty(t)
	db := openDB(t, pool)

	if err := migrations.Up(ctx, db); err != nil {
		t.Fatalf("Up: %v", err)
	}
	if got := appliedVersion(t, pool); got != latestVersion {
		t.Fatalf("version = %d, want %d", got, latestVersion)
	}
	for _, table := range []string{"users", "documents", "job_applications", "agent_tokens", "agent_audit_logs"} {
		if !tableExists(t, pool, table) {
			t.Errorf("table %s missing after Up", table)
		}
	}

	var out bytes.Buffer
	if err := migrations.Status(ctx, db, &out); err != nil {
		t.Fatalf("Status: %v", err)
	}
	for _, file := range []string{"0001_init.sql", "0002_guest_and_mcp.sql", "0003_supabase_rls_lockdown.sql"} {
		if !strings.Contains(out.String(), "applied "+file) {
			t.Errorf("status = %q, want %s applied", out.String(), file)
		}
	}
}

func TestUpIsRepeatable(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.NewEmpty(t)
	db := openDB(t, pool)

	for i := range 2 {
		if err := migrations.Up(ctx, db); err != nil {
			t.Fatalf("Up #%d: %v", i+1, err)
		}
	}
	if got := appliedVersion(t, pool); got != latestVersion {
		t.Fatalf("version = %d, want %d", got, latestVersion)
	}
	var rows int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM goose_db_version WHERE version_id > 0").Scan(&rows); err != nil {
		t.Fatalf("count goose rows: %v", err)
	}
	if rows != len(migrationFiles) {
		t.Fatalf("goose history rows = %d, want %d", rows, len(migrationFiles))
	}
}

// TestUpOnLegacySchema covers a database deployed with the old
// migrations.Apply: schema 0001-0003 present, no goose history table.
func TestUpOnLegacySchema(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.NewEmpty(t)

	for _, name := range []string{"0001_init.up.sql", "0002_guest_and_mcp.up.sql", "0003_supabase_rls_lockdown.up.sql"} {
		legacy, err := os.ReadFile(filepath.Join("testdata", "legacy", name)) //nolint:gosec // fixed fixture names from the literal list above
		if err != nil {
			t.Fatalf("read legacy %s: %v", name, err)
		}
		if _, err := pool.Exec(ctx, string(legacy)); err != nil {
			t.Fatalf("exec legacy %s: %v", name, err)
		}
	}
	if _, err := pool.Exec(ctx,
		`INSERT INTO users (email, username, password_hash, name) VALUES ('a@example.com', 'alice', 'x', 'Alice')`); err != nil {
		t.Fatalf("seed user: %v", err)
	}

	if err := migrations.Up(ctx, openDB(t, pool)); err != nil {
		t.Fatalf("Up on legacy schema: %v", err)
	}
	if got := appliedVersion(t, pool); got != latestVersion {
		t.Fatalf("version = %d, want %d", got, latestVersion)
	}
	var users int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM users").Scan(&users); err != nil {
		t.Fatalf("count users: %v", err)
	}
	if users != 1 {
		t.Fatalf("users = %d, want the seeded row kept", users)
	}
}

// TestDownSectionsRoundTrip runs every Down section and then Up again, so the
// Down SQL is exercised and leaves a schema Up can rebuild.
func TestDownSectionsRoundTrip(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	db := openDB(t, pool)

	provider, err := goose.NewProvider(goose.DialectPostgres, db, migrations.FS, goose.WithDisableGlobalRegistry(true))
	if err != nil {
		t.Fatalf("new provider: %v", err)
	}
	if _, err := provider.DownTo(ctx, 0); err != nil {
		t.Fatalf("DownTo(0): %v", err)
	}
	for _, table := range []string{"users", "agent_tokens", "agent_audit_logs"} {
		if tableExists(t, pool, table) {
			t.Errorf("table %s still exists after DownTo(0)", table)
		}
	}
	if err := migrations.Up(ctx, db); err != nil {
		t.Fatalf("Up after DownTo(0): %v", err)
	}
	if got := appliedVersion(t, pool); got != latestVersion {
		t.Fatalf("version = %d, want %d", got, latestVersion)
	}
}
