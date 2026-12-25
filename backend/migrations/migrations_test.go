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
	"time"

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

// Changing users waits for every reader, a backup included, and holds up all
// later requests meanwhile. 0009 gives up instead, changes nothing and can be
// run again.
func TestAccountIdentityGivesUpWhenUsersIsBusy(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	db := openDB(t, pool)
	provider, err := goose.NewProvider(goose.DialectPostgres, db, migrations.FS, goose.WithDisableGlobalRegistry(true))
	if err != nil {
		t.Fatalf("new provider: %v", err)
	}
	hasColumn := func() bool {
		t.Helper()
		var ok bool
		if err := pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM information_schema.columns
			WHERE table_name = 'users' AND column_name = 'email_verified_at')`).Scan(&ok); err != nil {
			t.Fatal(err)
		}
		return ok
	}
	// The lock pg_dump holds until it is done.
	whileBusy := func(run func(ctx context.Context) error) {
		t.Helper()
		backup, err := pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = backup.Rollback(ctx) }()
		if _, err := backup.Exec(ctx, "LOCK TABLE users IN ACCESS SHARE MODE"); err != nil {
			t.Fatal(err)
		}
		bounded, cancel := context.WithTimeout(ctx, 15*time.Second)
		defer cancel()
		if err := run(bounded); err == nil || !strings.Contains(err.Error(), "lock timeout") {
			t.Fatalf("err = %v, want a lock timeout", err)
		}
	}
	down := func(ctx context.Context) error { _, err := provider.DownTo(ctx, 8); return err }
	up := func(ctx context.Context) error { _, err := provider.UpTo(ctx, 9); return err }
	if _, err := provider.DownTo(ctx, 9); err != nil {
		t.Fatal(err)
	}

	whileBusy(down)
	if !hasColumn() || !tableExists(t, pool, "former_usernames") {
		t.Fatal("a failed Down must change nothing")
	}
	if err := down(ctx); err != nil {
		t.Fatalf("Down again: %v", err)
	}
	whileBusy(up)
	if hasColumn() || tableExists(t, pool, "email_challenges") {
		t.Fatal("a failed Up must change nothing")
	}
	if err := up(ctx); err != nil || !hasColumn() {
		t.Fatalf("Up again: %v", err)
	}
	// Only for that transaction: the connection goes back to the pool.
	var timeout string
	if err := pool.QueryRow(ctx, "SHOW lock_timeout").Scan(&timeout); err != nil || timeout != "0" {
		t.Fatalf("lock_timeout = %q, %v", timeout, err)
	}
}

// 0010 refers to users, which waits for every running write. It gives up instead,
// changes nothing, and can be run again, also over tables that exist already.
func TestAICreditsGivesUpAndRunsAgain(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	provider, err := goose.NewProvider(goose.DialectPostgres, openDB(t, pool), migrations.FS, goose.WithDisableGlobalRegistry(true))
	if err != nil {
		t.Fatalf("new provider: %v", err)
	}
	if _, err := provider.DownTo(ctx, 9); err != nil {
		t.Fatalf("Down: %v", err)
	}
	tables := []string{"credit_accounts", "credit_entries", "ai_requests", "ai_budget_months",
		"credit_orders", "bank_transactions", "trial_addresses"}
	expect := func(want bool) {
		t.Helper()
		for _, table := range tables {
			if tableExists(t, pool, table) != want {
				t.Errorf("table %s: exists = %v, want %v", table, !want, want)
			}
		}
	}
	expect(false)

	write, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = write.Rollback(ctx) }()
	if _, err := write.Exec(ctx, "LOCK TABLE users IN ROW EXCLUSIVE MODE"); err != nil {
		t.Fatal(err)
	}
	bounded, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	if _, err := provider.UpTo(bounded, 10); err == nil || !strings.Contains(err.Error(), "lock timeout") {
		t.Fatalf("err = %v, want a lock timeout", err)
	}
	expect(false)
	if err := write.Rollback(ctx); err != nil {
		t.Fatal(err)
	}

	for range 2 {
		if _, err := provider.UpTo(ctx, 10); err != nil {
			t.Fatalf("Up: %v", err)
		}
		expect(true)
		if _, err := pool.Exec(ctx, "DELETE FROM goose_db_version WHERE version_id = 10"); err != nil {
			t.Fatal(err)
		}
	}
}

// 0011 changes a table that may hold transfers, and can be run again.
func TestBankTransactionSourceKeepsTransfers(t *testing.T) {
	ctx := context.Background()
	pool := pgtest.New(t)
	provider, err := goose.NewProvider(goose.DialectPostgres, openDB(t, pool), migrations.FS, goose.WithDisableGlobalRegistry(true))
	if err != nil {
		t.Fatalf("new provider: %v", err)
	}
	if _, err := provider.DownTo(ctx, 10); err != nil {
		t.Fatalf("Down: %v", err)
	}
	if _, err := pool.Exec(ctx, `INSERT INTO bank_transactions (id, provider, provider_tx_id, account, amount_vnd, content, state, occurred_at, created_at)
		VALUES (gen_random_uuid(), 'sepay', '1', 'a', 1, '', 'attention', now(), now())`); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if _, err := provider.UpTo(ctx, 11); err != nil {
			t.Fatalf("Up: %v", err)
		}
		var source string
		if err := pool.QueryRow(ctx, "SELECT source FROM bank_transactions").Scan(&source); err != nil || source != "webhook" {
			t.Fatalf("source = %q, %v", source, err)
		}
		if _, err := pool.Exec(ctx, "DELETE FROM goose_db_version WHERE version_id = 11"); err != nil {
			t.Fatal(err)
		}
	}
}
