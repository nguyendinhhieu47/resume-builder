package postgres

import (
	"strings"
	"testing"
)

func TestOpenMigrationDB_RefusesTheTransactionPooler(t *testing.T) {
	const secret = "s3cr3t"
	if _, err := OpenMigrationDB("postgres://u:" + secret + "@db.example.invalid:6543/db"); err == nil || strings.Contains(err.Error(), secret) {
		t.Errorf("transaction pooler: err = %v, want a refusal without the password", err)
	}
	db, err := OpenMigrationDB("postgres://u:" + secret + "@db.example.invalid:5432/db")
	if err != nil {
		t.Fatalf("session pooler: %v", err)
	}
	_ = db.Close()
}
