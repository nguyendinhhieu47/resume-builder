//go:build integration

package app

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/config"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
)

func testConfig(t *testing.T, databaseURL string, autoMigrate bool) config.Config {
	t.Helper()
	t.Setenv("APP_ENV", "development")
	t.Setenv("DATABASE_URL", databaseURL)
	t.Setenv("DATABASE_DIRECT_URL", "")
	t.Setenv("AUTO_MIGRATE", strconv.FormatBool(autoMigrate))
	cfg, err := config.Load()
	if err != nil {
		t.Fatalf("config.Load: %v", err)
	}
	return cfg
}

func get(t *testing.T, h http.Handler, path string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, path, http.NoBody)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestNew_ServesHealthz(t *testing.T) {
	pool := pgtest.New(t)
	cfg := testConfig(t, pool.Config().ConnString(), false)
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))

	h, closeApp, err := New(t.Context(), cfg, logger)
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	defer closeApp()

	for _, path := range []string{"/healthz", "/readyz", "/api/v1/health"} {
		if rec := get(t, h, path); rec.Code != http.StatusOK {
			t.Errorf("GET %s: status = %d, want 200 (body %s)", path, rec.Code, rec.Body.String())
		}
	}
}

func TestNew_AutoMigrateAppliesMigrations(t *testing.T) {
	pool := pgtest.NewEmpty(t)
	cfg := testConfig(t, pool.Config().ConnString(), true)
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))

	h, closeApp, err := New(t.Context(), cfg, logger)
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	defer closeApp()

	var exists bool
	if err := pool.QueryRow(t.Context(), "SELECT to_regclass('public.users') IS NOT NULL").Scan(&exists); err != nil {
		t.Fatalf("query schema: %v", err)
	}
	if !exists {
		t.Fatal("users table missing: AUTO_MIGRATE=true did not apply migrations")
	}
	if rec := get(t, h, "/readyz"); rec.Code != http.StatusOK {
		t.Errorf("GET /readyz: status = %d, want 200", rec.Code)
	}
}

func TestNew_UnreachableDatabaseFailsWithinBudget(t *testing.T) {
	// Port 1 refuses connections, so every ping fails fast.
	cfg := testConfig(t, "postgres://ezcv:ezcv@127.0.0.1:1/ezcv?sslmode=disable&connect_timeout=1", false)
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))

	ctx, cancel := context.WithTimeout(t.Context(), 20*time.Second)
	defer cancel()
	start := time.Now()
	h, closeApp, err := New(ctx, cfg, logger)
	if err == nil {
		closeApp()
		t.Fatal("New: want an error for an unreachable database, got nil")
	}
	if h != nil || closeApp != nil {
		t.Errorf("New: want nil handler and close func on error")
	}
	if elapsed := time.Since(start); elapsed > 15*time.Second {
		t.Errorf("New took %s on an unreachable database, want the default retry budget", elapsed)
	}
}
