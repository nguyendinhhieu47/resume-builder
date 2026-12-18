package main

import (
	"bytes"
	"context"
	"strings"
	"testing"
)

func TestRun_UnknownCommand(t *testing.T) {
	var out, errb bytes.Buffer
	if code := run(context.Background(), []string{"nope"}, &out, &errb); code != 2 {
		t.Fatalf("code = %d, want 2", code)
	}
	if !strings.Contains(errb.String(), "usage: ezcv") {
		t.Errorf("stderr = %q, want usage", errb.String())
	}
	if out.Len() != 0 {
		t.Errorf("stdout = %q, want empty", out.String())
	}
}

func TestRun_NoArgs(t *testing.T) {
	var out, errb bytes.Buffer
	if code := run(context.Background(), nil, &out, &errb); code != 2 {
		t.Fatalf("code = %d, want 2", code)
	}
	if !strings.Contains(errb.String(), "usage: ezcv") {
		t.Errorf("stderr = %q, want usage", errb.String())
	}
}

func TestRun_MigrateUsage(t *testing.T) {
	for _, args := range [][]string{{"migrate"}, {"migrate", "down"}, {"migrate", "up", "extra"}} {
		var out, errb bytes.Buffer
		if code := run(context.Background(), args, &out, &errb); code != 2 {
			t.Errorf("run(%v) = %d, want 2", args, code)
		}
		if !strings.Contains(errb.String(), "usage: ezcv") {
			t.Errorf("run(%v) stderr = %q, want usage", args, errb.String())
		}
	}
}

func TestRun_Version(t *testing.T) {
	var out, errb bytes.Buffer
	if code := run(context.Background(), []string{"version"}, &out, &errb); code != 0 {
		t.Fatalf("code = %d, want 0", code)
	}
	if want := "ezcv dev (commit unknown, built unknown)\n"; out.String() != want {
		t.Errorf("stdout = %q, want %q", out.String(), want)
	}
}

func TestRun_MigrateUnreachableDatabaseDoesNotLeakPassword(t *testing.T) {
	const secret = "s3cr3t-password"
	t.Setenv("APP_ENV", "development")
	t.Setenv("DATABASE_URL", "")
	t.Setenv("DATABASE_DIRECT_URL", "postgres://user:"+secret+"@127.0.0.1:1/db?connect_timeout=1")
	for _, sub := range []string{"up", "status"} {
		var out, errb bytes.Buffer
		if code := run(context.Background(), []string{"migrate", sub}, &out, &errb); code != 1 {
			t.Fatalf("migrate %s: code = %d, want 1; stderr %q", sub, code, errb.String())
		}
		if !strings.Contains(errb.String(), "ezcv migrate "+sub+":") {
			t.Errorf("migrate %s: stderr = %q, want the failure", sub, errb.String())
		}
		if strings.Contains(errb.String(), secret) || strings.Contains(out.String(), secret) {
			t.Errorf("migrate %s leaked the database password: %q", sub, errb.String())
		}
	}
}
