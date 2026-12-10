package migrations

import (
	"context"
	_ "embed"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed 0001_init.up.sql
var initUpSQL string

//go:embed 0002_guest_and_mcp.up.sql
var guestAndMCPUpSQL string

//go:embed 0003_supabase_rls_lockdown.up.sql
var supabaseRLSLockdownUpSQL string

// Apply runs embedded idempotent schema migrations at server startup.
func Apply(ctx context.Context, pool *pgxpool.Pool) error {
	if _, err := pool.Exec(ctx, initUpSQL); err != nil {
		return fmt.Errorf("apply 0001_init.up.sql: %w", err)
	}
	if _, err := pool.Exec(ctx, guestAndMCPUpSQL); err != nil {
		return fmt.Errorf("apply 0002_guest_and_mcp.up.sql: %w", err)
	}
	if _, err := pool.Exec(ctx, supabaseRLSLockdownUpSQL); err != nil {
		return fmt.Errorf("apply 0003_supabase_rls_lockdown.up.sql: %w", err)
	}
	return nil
}
