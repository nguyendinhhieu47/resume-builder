package main

import (
	"context"
	"database/sql"
	"fmt"
	"io"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/stdlib"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/config"
	"github.com/nguyendinhhieu47/resume-builder/backend/migrations"
)

// runMigrate applies pending migrations ("up") or prints their state
// ("status") on DATABASE_DIRECT_URL, falling back to DATABASE_URL.
func runMigrate(ctx context.Context, sub string, stdout, stderr io.Writer) int {
	cfg, err := config.Load()
	if err != nil {
		writeError(stderr, "migrate "+sub, err)
		return 1
	}
	db, err := openMigrationDB(cfg.MigrationDatabaseURL())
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

// migrateUp applies pending migrations on dsn; used by `ezcv api` when
// AUTO_MIGRATE=true.
func migrateUp(ctx context.Context, dsn string) error {
	db, err := openMigrationDB(dsn)
	if err != nil {
		return err
	}
	defer func() { _ = db.Close() }()
	return migrations.Up(ctx, db)
}

// openMigrationDB opens a database/sql handle over pgx for goose. It uses the
// simple query protocol so it also works through a PgBouncer-style pooler,
// which cannot keep prepared statements across transactions.
func openMigrationDB(dsn string) (*sql.DB, error) {
	connCfg, err := pgx.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("parse database url: %w", err)
	}
	connCfg.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol
	return stdlib.OpenDB(*connCfg), nil
}
