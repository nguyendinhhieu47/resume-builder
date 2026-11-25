package migrations

import (
	"context"
	_ "embed"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed 0001_init.up.sql
var initUpSQL string

// Apply runs embedded idempotent schema migrations at server startup.
func Apply(ctx context.Context, pool *pgxpool.Pool) error {
	if _, err := pool.Exec(ctx, initUpSQL); err != nil {
		return fmt.Errorf("apply 0001_init.up.sql: %w", err)
	}
	return nil
}
