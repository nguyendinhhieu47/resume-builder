package main

import (
	"context"
	"io"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/config"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/migrations"
)

// runMigrate applies pending migrations ("up") or prints their state
// ("status") on DATABASE_DIRECT_URL, falling back to DATABASE_URL. It loads
// only the database settings, so a migration job needs no API secrets.
func runMigrate(ctx context.Context, sub string, stdout, stderr io.Writer) int {
	cfg, err := config.LoadDatabase()
	if err != nil {
		writeError(stderr, "migrate "+sub, err)
		return 1
	}
	db, err := postgres.OpenMigrationDB(cfg.MigrationDatabaseURL())
	if err != nil {
		writeError(stderr, "migrate "+sub, err)
		return 1
	}
	defer func() { _ = db.Close() }()

	if sub == "up" {
		err = migrations.Up(ctx, db)
	} else {
		err = migrations.Status(ctx, db, stdout)
	}
	if err != nil {
		writeError(stderr, "migrate "+sub, err)
		return 1
	}
	return 0
}
