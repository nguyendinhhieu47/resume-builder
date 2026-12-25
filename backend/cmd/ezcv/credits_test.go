package main

import (
	"bytes"
	"context"
	"strings"
	"testing"
)

// Wrong usage is refused before the database is opened.
func TestRun_CreditsUsage(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("DATABASE_URL", "postgres://user:pw@127.0.0.1:1/db?connect_timeout=1")
	t.Setenv("DATABASE_DIRECT_URL", "")
	const id = "11111111-2222-4333-8444-555555555555"
	for line, want := range map[string]string{ //nolint:gosec // command lines, not credentials (G101)
		"credits":                                             "usage: ezcv credits",
		"credits nope":                                        "unknown command",
		"credits unmatched extra":                             "unexpected argument",
		"credits unmatched --all":                             "not defined",
		"credits grant":                                       "--email is required",
		"credits grant --email a@b.co --note n":               "--credits is required",
		"credits grant --email a@b.co --credits 1":            "--note is required",
		"credits grant --email a@b.co --credits ten --note n": "whole number",
		"credits grant --email a@b.co --credits 1 --note n --transaction":       "needs an argument",
		"credits grant --email a@b.co --credits 1 --note n --transaction=":      "not an id",
		"credits grant --email a@b.co --credits 1 --note n --transaction 92704": "not an id",
		"credits grant --email a@b.co --credits 1 --note n --yes false":         "unexpected argument",
		"credits grant --mail a@b.co":                                           "not defined",
		"credits refund --note n":                                               "--transaction is required",
		"credits refund --transaction " + id:                                    "--note is required",
		"credits refund --transaction abc --note n":                             "not an id",
		"credits report --month=":                                               "--month",
		"credits report 2026-12":                                                "unexpected argument",
		"credits find":                                                          "one of",
		"credits find --order EZCVAAAAAAAA --email a@b.co":                      "one of",
		"credits find --order=":                                                 "one of",
		"credits dismiss --note n":                                              "--transaction is required",
		"credits dismiss --transaction " + id:                                   "--note is required",
	} {
		var out, errb bytes.Buffer
		if code := run(context.Background(), strings.Fields(line), &out, &errb); code != 2 {
			t.Errorf("%q = %d, want 2; %s", line, code, errb.String())
		}
		if !strings.Contains(errb.String(), want) || out.Len() != 0 {
			t.Errorf("%q: stderr %q, want %q; stdout %q", line, errb.String(), want, out.String())
		}
	}
}

func TestRun_CreditsHelp(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("DATABASE_URL", "postgres://user:pw@127.0.0.1:1/db?connect_timeout=1")
	for _, line := range []string{"--help", "-h", "help", "grant --help", "report -h", "refund --transaction x --help"} {
		var out, errb bytes.Buffer
		if code := run(context.Background(), append([]string{"credits"}, strings.Fields(line)...), &out, &errb); code != 0 {
			t.Errorf("%q = %d, want 0; %s", line, code, errb.String())
		}
		if !strings.Contains(out.String(), "usage: ezcv credits") || errb.Len() != 0 {
			t.Errorf("%q: stdout %q, stderr %q", line, out.String(), errb.String())
		}
	}
}

func TestRun_CreditsUnreachableDatabaseDoesNotLeakPassword(t *testing.T) {
	const secret = "s3cr3t-password"
	t.Setenv("APP_ENV", "development")
	t.Setenv("DATABASE_URL", "postgres://postgres.projectref:"+secret+"@127.0.0.1:1/db?connect_timeout=1")
	t.Setenv("DATABASE_DIRECT_URL", "")
	var out, errb bytes.Buffer
	if code := run(context.Background(), []string{"credits", "report"}, &out, &errb); code != 1 {
		t.Fatalf("code = %d, want 1; %s", code, errb.String())
	}
	// A pooler host is shared by projects: only the user tells them apart.
	if !strings.Contains(errb.String(), "ezcv credits report: environment development, host 127.0.0.1:1, user postgres.projectref\n") || strings.Contains(errb.String(), secret) {
		t.Errorf("stderr = %q", errb.String())
	}
}

func TestFormats(t *testing.T) {
	for got, want := range map[string]string{
		vnd(0): "0 VND", vnd(999): "999 VND", vnd(1_025_000): "1,025,000 VND",
		usd(12_000, 4): "0.0120 USD", usd(3_333, 6): "0.003333 USD",
		oneLine("a\nb\x1b[31m\u202ec đã"): "a b [31m c đã",
	} {
		if got != want {
			t.Errorf("%q, want %q", got, want)
		}
	}
}
