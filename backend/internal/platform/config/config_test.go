package config

import "testing"

func TestLoadRejectsInsecureJWTSecretInProduction(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("DATABASE_URL", "postgres://postgres.proj:pw@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres")
	t.Setenv("JWT_SECRET", "")

	if _, err := Load(); err == nil {
		t.Fatal("expected error when JWT_SECRET is default/empty in production, got nil")
	}

	t.Setenv("JWT_SECRET", "too-short")
	if _, err := Load(); err == nil {
		t.Fatal("expected error when JWT_SECRET is shorter than 32 chars in production, got nil")
	}

	t.Setenv("JWT_SECRET", "0123456789abcdef0123456789abcdef-strong-secret")
	cfg, err := Load()
	if err != nil {
		t.Fatalf("expected valid production config, got error: %v", err)
	}
	if cfg.AppEnv != "production" {
		t.Fatalf("expected AppEnv=production, got %s", cfg.AppEnv)
	}
}

func TestLoadAppEnvValidation(t *testing.T) {
	t.Setenv("APP_ENV", "qa")
	if _, err := Load(); err == nil {
		t.Fatal("expected error for unknown APP_ENV")
	}

	t.Setenv("APP_ENV", "staging")
	t.Setenv("JWT_SECRET", "0123456789abcdef0123456789abcdef-strong-secret")
	t.Setenv("DATABASE_URL", "postgres://ezcv:ezcv_secret@localhost:5432/ezcv?sslmode=disable")
	if _, err := Load(); err == nil {
		t.Fatal("expected error when staging points to a local database")
	}

	t.Setenv("DATABASE_URL", "postgres://postgres.stg:pw@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres")
	cfg, err := Load()
	if err != nil {
		t.Fatalf("expected valid staging config, got %v", err)
	}
	if cfg.AppEnv != "staging" {
		t.Fatalf("expected AppEnv=staging, got %s", cfg.AppEnv)
	}
}

func TestLoadSupabaseDatabaseSettings(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("DATABASE_URL", "postgres://postgres.proj:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres")
	t.Setenv("DATABASE_DIRECT_URL", "postgres://postgres.proj:pw@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres")
	t.Setenv("AUTO_MIGRATE", "false")
	t.Setenv("DB_MAX_CONNS", "15")
	t.Setenv("DB_MIN_CONNS", "2")
	t.Setenv("DB_QUERY_EXEC_MODE", "simple_protocol")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("unexpected error loading config: %v", err)
	}
	if cfg.DatabaseDirectURL == "" {
		t.Fatal("expected DatabaseDirectURL to be loaded")
	}
	if cfg.AutoMigrate {
		t.Fatal("expected AutoMigrate=false")
	}
	if cfg.DBMaxConns != 15 || cfg.DBMinConns != 2 {
		t.Fatalf("expected pool bounds 15/2, got %d/%d", cfg.DBMaxConns, cfg.DBMinConns)
	}
	if cfg.DBQueryExecMode != "simple_protocol" {
		t.Fatalf("expected DBQueryExecMode=simple_protocol, got %s", cfg.DBQueryExecMode)
	}

	t.Setenv("DB_QUERY_EXEC_MODE", "invalid_mode")
	if _, err := Load(); err == nil {
		t.Fatal("expected error for invalid DB_QUERY_EXEC_MODE, got nil")
	}
}
