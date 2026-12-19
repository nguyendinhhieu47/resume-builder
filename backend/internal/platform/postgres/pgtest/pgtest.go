// Package pgtest gives integration tests a throwaway Postgres database.
//
// One postgres:17-alpine testcontainer starts per test binary, on first use.
// Every call creates a fresh database in it, so tests are isolated from each
// other and may run in parallel. The container is removed by the
// testcontainers reaper when the test binary exits.
package pgtest

import (
	"context"
	"fmt"
	"net/url"
	"sync"
	"sync/atomic"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	tcpostgres "github.com/testcontainers/testcontainers-go/modules/postgres"

	"github.com/nguyendinhhieu47/resume-builder/backend/migrations"
)

// Image is the Postgres image every integration test runs against.
const Image = "postgres:17-alpine"

var (
	startOnce sync.Once
	superURL  string // superuser connection to the maintenance database
	startErr  error
	dbSeq     atomic.Int64
)

func start() {
	ctx := context.Background()
	ctr, err := tcpostgres.Run(ctx, Image,
		tcpostgres.WithDatabase("postgres"),
		tcpostgres.WithUsername("postgres"),
		tcpostgres.WithPassword("postgres"),
		tcpostgres.BasicWaitStrategies(),
	)
	if err != nil {
		startErr = fmt.Errorf("start %s container: %w", Image, err)
		return
	}
	superURL, startErr = ctr.ConnectionString(ctx, "sslmode=disable")
}

// New returns a pool on a fresh database with every migration applied. The
// pool is closed and the database dropped when the test ends.
func New(t testing.TB) *pgxpool.Pool {
	t.Helper()
	pool := NewEmpty(t)
	db := stdlib.OpenDBFromPool(pool)
	defer func() { _ = db.Close() }()
	if err := migrations.Up(context.Background(), db); err != nil {
		t.Fatalf("pgtest: apply migrations: %v", err)
	}
	return pool
}

// NewEmpty returns a pool on a fresh database without any migration applied,
// for tests of the migrations themselves.
func NewEmpty(t testing.TB) *pgxpool.Pool {
	t.Helper()
	startOnce.Do(start)
	if startErr != nil {
		t.Fatalf("pgtest: %v", startErr)
	}
	ctx := context.Background()
	name := fmt.Sprintf("pgtest_%d", dbSeq.Add(1))

	if err := superExec(ctx, "CREATE DATABASE "+pgx.Identifier{name}.Sanitize()); err != nil {
		t.Fatalf("pgtest: create database %s: %v", name, err)
	}
	dbURL, err := withDatabase(superURL, name)
	if err != nil {
		t.Fatalf("pgtest: %v", err)
	}
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatalf("pgtest: open pool on %s: %v", name, err)
	}
	t.Cleanup(func() {
		pool.Close()
		if err := superExec(context.Background(), "DROP DATABASE IF EXISTS "+pgx.Identifier{name}.Sanitize()+" WITH (FORCE)"); err != nil {
			t.Errorf("pgtest: drop database %s: %v", name, err)
		}
	})
	return pool
}

// superExec runs one statement as the superuser on the maintenance database.
// CREATE/DROP DATABASE cannot run inside a transaction, so each gets its own
// short-lived connection.
func superExec(ctx context.Context, stmt string) error {
	conn, err := pgx.Connect(ctx, superURL)
	if err != nil {
		return fmt.Errorf("connect as superuser: %w", err)
	}
	defer func() { _ = conn.Close(ctx) }()
	_, err = conn.Exec(ctx, stmt)
	return err
}

func withDatabase(raw, name string) (string, error) {
	u, err := url.Parse(raw)
	if err != nil {
		return "", fmt.Errorf("parse connection string: %w", err)
	}
	u.Path = "/" + name
	return u.String(), nil
}
