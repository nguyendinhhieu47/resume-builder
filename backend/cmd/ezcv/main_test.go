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

// The compose `migrate` service passes only the database settings: in
// production, `ezcv migrate` must get past configuration to the database
// instead of failing on API-only secrets such as CRON_SECRET.
func TestRun_MigrateProductionNeedsNoAPISecrets(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("JWT_SECRET", "")
	t.Setenv("CRON_SECRET", "")
	t.Setenv("DATABASE_URL", "postgres://user:pw@db.example.invalid:6543/db")
	t.Setenv("DATABASE_DIRECT_URL", "postgres://user:pw@127.0.0.1:1/db?connect_timeout=1")
	var out, errb bytes.Buffer
	if code := run(context.Background(), []string{"migrate", "status"}, &out, &errb); code != 1 {
		t.Fatalf("code = %d, want 1 (unreachable database); stderr %q", code, errb.String())
	}
	for _, setting := range []string{"CRON_SECRET", "JWT_SECRET"} {
		if strings.Contains(errb.String(), setting) {
			t.Errorf("migrate failed on %s, want a database error: %q", setting, errb.String())
		}
	}
}

func TestRun_HealthcheckProductionNeedsNoAPISecrets(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("JWT_SECRET", "")
	t.Setenv("CRON_SECRET", "")
	t.Setenv("PORT", "1")
	var out, errb bytes.Buffer
	if code := run(context.Background(), []string{"healthcheck"}, &out, &errb); code != 1 {
		t.Fatalf("code = %d, want 1 (nothing listens on port 1)", code)
	}
	if errb.Len() != 0 {
		t.Errorf("healthcheck failed on configuration: %q", errb.String())
	}
}

func TestWithDefaultCommand(t *testing.T) {
	cases := []struct {
		name string
		args []string
		def  string
		want []string
	}{
		{"no default keeps empty args", nil, "", nil},
		{"default fills empty args", nil, "api", []string{"api"}},
		{"explicit args win over the default", []string{"migrate", "up"}, "api", []string{"migrate", "up"}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got := withDefaultCommand(c.args, c.def)
			if strings.Join(got, " ") != strings.Join(c.want, " ") || len(got) != len(c.want) {
				t.Errorf("withDefaultCommand(%v, %q) = %v, want %v", c.args, c.def, got, c.want)
			}
		})
	}
}
