// Package migrations embeds the goose SQL migrations and applies them.
//
// Every statement stays idempotent (IF NOT EXISTS, guarded DO blocks) so a
// database created by the pre-goose startup migrator, which has the schema but
// no goose_db_version table, migrates cleanly on the first Up.
package migrations

import (
	"context"
	"database/sql"
	"embed"
	"fmt"
	"io"
	"log/slog"
	"time"

	"github.com/pressly/goose/v3"
	"github.com/pressly/goose/v3/lock"
)

// FS holds every *.sql migration file.
//
//go:embed *.sql
var FS embed.FS

// Up applies every pending migration. A Postgres session advisory lock
// serialises concurrent callers (CI migrate job, AUTO_MIGRATE instances).
func Up(ctx context.Context, db *sql.DB) error {
	provider, err := newProvider(db)
	if err != nil {
		return err
	}
	results, err := provider.Up(ctx)
	if err != nil {
		return fmt.Errorf("goose up: %w", err)
	}
	for _, r := range results {
		slog.InfoContext(ctx, "migration applied",
			"version", r.Source.Version,
			"file", r.Source.Path,
			"duration", r.Duration.String(),
		)
	}
	return nil
}

// Status writes one line per migration: "<state> <file> <applied at>".
func Status(ctx context.Context, db *sql.DB, w io.Writer) error {
	provider, err := newProvider(db)
	if err != nil {
		return err
	}
	statuses, err := provider.Status(ctx)
	if err != nil {
		return fmt.Errorf("goose status: %w", err)
	}
	for _, s := range statuses {
		applied := "-"
		if s.State == goose.StateApplied {
			applied = s.AppliedAt.UTC().Format(time.RFC3339)
		}
		if _, err := fmt.Fprintf(w, "%s %s %s\n", s.State, s.Source.Path, applied); err != nil {
			return fmt.Errorf("write status: %w", err)
		}
	}
	return nil
}

func newProvider(db *sql.DB) (*goose.Provider, error) {
	locker, err := lock.NewPostgresSessionLocker()
	if err != nil {
		return nil, fmt.Errorf("create migration locker: %w", err)
	}
	provider, err := goose.NewProvider(goose.DialectPostgres, db, FS,
		goose.WithSessionLocker(locker),
		goose.WithDisableGlobalRegistry(true),
	)
	if err != nil {
		return nil, fmt.Errorf("create goose provider: %w", err)
	}
	return provider, nil
}
