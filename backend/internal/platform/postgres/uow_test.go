package postgres

import (
	"errors"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

func TestBuildPoolConfigLocalPostgres(t *testing.T) {
	cfg, err := BuildPoolConfig("postgres://ezcv:ezcv_secret@localhost:5432/ezcv?sslmode=disable", PoolOptions{})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if cfg.ConnConfig.TLSConfig != nil {
		t.Fatal("expected nil TLSConfig for sslmode=disable local postgres")
	}
	if cfg.MaxConns != 10 {
		t.Fatalf("expected default MaxConns=10, got %d", cfg.MaxConns)
	}
	if cfg.ConnConfig.DefaultQueryExecMode == pgx.QueryExecModeSimpleProtocol {
		t.Fatal("did not expect SimpleProtocol for direct local postgres")
	}
}

func TestBuildPoolConfigSupabaseTransactionPooler(t *testing.T) {
	cfg, err := BuildPoolConfig(
		"postgres://postgres.projref:secret@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres",
		PoolOptions{MaxConns: 8, MinConns: 1, QueryExecMode: "auto"},
	)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if cfg.ConnConfig.TLSConfig == nil {
		t.Fatal("expected TLSConfig to be configured automatically for Supabase pooler")
	}
	if cfg.ConnConfig.DefaultQueryExecMode != pgx.QueryExecModeSimpleProtocol {
		t.Fatalf("expected SimpleProtocol for Supabase pooler, got %v", cfg.ConnConfig.DefaultQueryExecMode)
	}
	if cfg.MaxConns != 8 || cfg.MinConns != 1 {
		t.Fatalf("expected MaxConns=8 MinConns=1, got %d/%d", cfg.MaxConns, cfg.MinConns)
	}
}

func TestBuildPoolConfigSupabaseDirect(t *testing.T) {
	cfg, err := BuildPoolConfig(
		"postgres://postgres:secret@db.projref.supabase.co:5432/postgres",
		PoolOptions{QueryExecMode: "auto"},
	)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if cfg.ConnConfig.TLSConfig == nil {
		t.Fatal("expected TLSConfig to be configured automatically for Supabase direct host")
	}
	if cfg.ConnConfig.DefaultQueryExecMode == pgx.QueryExecModeSimpleProtocol {
		t.Fatal("did not expect SimpleProtocol forced on direct port 5432 host")
	}
}

func TestBuildPoolConfigExplicitExecModeOverride(t *testing.T) {
	cfg, err := BuildPoolConfig(
		"postgres://ezcv:ezcv_secret@localhost:5432/ezcv?sslmode=disable",
		PoolOptions{QueryExecMode: "exec"},
	)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if cfg.ConnConfig.DefaultQueryExecMode != pgx.QueryExecModeExec {
		t.Fatalf("expected QueryExecModeExec, got %v", cfg.ConnConfig.DefaultQueryExecMode)
	}
}

func TestIsForeignKeyViolation(t *testing.T) {
	fkErr := &pgconn.PgError{Code: "23503", ConstraintName: "documents_user_id_fkey"}
	if !IsForeignKeyViolation(fkErr, "documents_user_id_fkey") {
		t.Fatal("expected matching FK constraint to return true")
	}
	if !IsForeignKeyViolation(fkErr, "") {
		t.Fatal("expected empty constraint filter to match any 23503 error")
	}
	if IsForeignKeyViolation(fkErr, "other_fkey") {
		t.Fatal("expected mismatched constraint name to return false")
	}
	if IsForeignKeyViolation(errors.New("plain error"), "documents_user_id_fkey") {
		t.Fatal("expected non-PgError to return false")
	}
	uniqueErr := &pgconn.PgError{Code: "23505", ConstraintName: "documents_user_id_fkey"}
	if IsForeignKeyViolation(uniqueErr, "documents_user_id_fkey") {
		t.Fatal("expected non-23503 SQLSTATE to return false")
	}
}
