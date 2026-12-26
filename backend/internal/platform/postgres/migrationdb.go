package postgres

import (
	"database/sql"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/stdlib"
)

// transactionPoolerPort is Supabase's. Each transaction there may run on another
// session, and the lock that keeps two migrations apart belongs to one session.
const transactionPoolerPort = 6543

// OpenMigrationDB opens a database/sql handle over pgx for goose. It uses the
// simple query protocol, which needs no prepared statements, and refuses the
// transaction pooler.
func OpenMigrationDB(dsn string) (*sql.DB, error) {
	connCfg, err := pgx.ParseConfig(dsn)
	if err != nil {
		return nil, fmt.Errorf("parse database url: %w", err)
	}
	if connCfg.Port == transactionPoolerPort {
		return nil, errors.New("migrations cannot run through the transaction pooler (port 6543): set DATABASE_DIRECT_URL to the session pooler (port 5432)")
	}
	connCfg.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol
	return stdlib.OpenDB(*connCfg), nil
}
