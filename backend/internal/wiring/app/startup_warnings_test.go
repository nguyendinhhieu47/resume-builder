package app

import (
	"bytes"
	"log/slog"
	"net/http"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/config"
)

// newTestRouter is the router New builds, without connecting to pool.
func newTestRouter(t *testing.T, cfg config.Config, logger *slog.Logger, pool *pgxpool.Pool) http.Handler {
	t.Helper()
	mailer, err := newMailer(cfg, logger)
	if err != nil {
		t.Fatal(err)
	}
	return newRouter(cfg, logger, pool, mailer)
}

// A server that cannot send as told must not start, and says so before it needs the database.
func TestNew_RefusesAnIncompleteEmailDriver(t *testing.T) {
	t.Setenv("EMAIL_DRIVER", "smtp")
	t.Setenv("EMAIL_FROM", "EzCV <ezcv@example.com>")
	t.Setenv("SMTP_HOST", "")
	cfg, err := config.Load()
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := New(t.Context(), cfg, slog.New(slog.DiscardHandler)); err == nil || !strings.Contains(err.Error(), "SMTP_HOST") {
		t.Fatalf("err = %v, want one that names SMTP_HOST", err)
	}
}

// startupLogs is what a server with these settings logs when it starts.
func startupLogs(t *testing.T, change func(*config.Config)) string {
	t.Helper()
	cfg, err := config.Load()
	if err != nil {
		t.Fatal(err)
	}
	cfg.GeminiAPIKey = "owner-key"
	change(&cfg)
	var logs bytes.Buffer
	newTestRouter(t, cfg, slog.New(slog.NewTextHandler(&logs, nil)), nil)
	return logs.String()
}

// The texts of the site say that the CV goes to Google's Gemini.
func TestNewRouter_WarnsWhenEzCVAIDoesNotRunOnGemini(t *testing.T) {
	for _, tc := range []struct {
		name, gemini, openAI string
		want                 int
	}{
		{"only OpenAI", "", "owner-key", 1},
		{"Gemini", "owner-key", "", 0},
		{"both, so Gemini", "owner-key", "owner-key", 0},
		{"no AI", "", "", 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			cfg, err := config.Load()
			if err != nil {
				t.Fatal(err)
			}
			cfg.GeminiAPIKey, cfg.OpenAIAPIKey = tc.gemini, tc.openAI
			var logs bytes.Buffer
			newTestRouter(t, cfg, slog.New(slog.NewTextHandler(&logs, nil)), nil)
			if got := strings.Count(logs.String(), "runs on OpenAI"); got != tc.want {
				t.Errorf("%d warnings, want %d: %s", got, tc.want, logs.String())
			}
			if strings.Contains(logs.String(), "owner-key") {
				t.Error("the log holds the key")
			}
		})
	}
}

// Open to everyone is meant for a private copy.
func TestNewRouter_WarnsAboutUnlimited(t *testing.T) {
	selling := func(c *config.Config) {
		c.SePayWebhookSecret, c.PaymentBank, c.PaymentAccount, c.PaymentHolder = "whsec", "MBBank", "0123", "A"
	}
	const open, unsold = "everyone can use EzCV AI on your key", "credits are not on sale although payments are set up"
	for name, tc := range map[string]struct {
		change       func(*config.Config)
		open, unsold bool
	}{
		"a private copy":  {func(c *config.Config) { c.EzCVAIUnlimited = true }, false, false},
		"in production":   {func(c *config.Config) { c.EzCVAIUnlimited, c.AppEnv = true, "production" }, true, false},
		"with payments":   {func(c *config.Config) { c.EzCVAIUnlimited = true; selling(c) }, true, true},
		"credits instead": {func(c *config.Config) { c.AppEnv = "production"; selling(c); c.SupportEmail = "" }, false, true},
	} {
		t.Run(name, func(t *testing.T) {
			logs := startupLogs(t, tc.change)
			if got := strings.Count(logs, "EZCV_AI_UNLIMITED=true"); (got == 1) != tc.open || got > 1 || strings.Contains(logs, open) != tc.open {
				t.Errorf("open to everyone: %v: %s", tc.open, logs)
			}
			if strings.Contains(logs, unsold) != tc.unsold {
				t.Errorf("not on sale: %v: %s", tc.unsold, logs)
			}
		})
	}
}

// No request fits into such a budget, which is easily set by mistake.
func TestNewRouter_WarnsAboutBudgetsBelowOneRequest(t *testing.T) {
	for name, tc := range map[string]struct {
		trial, total             float64
		key                      string
		trialWarned, totalWarned bool
	}{
		"the defaults":         {5, 50, "k", false, false},
		"exactly one request":  {0.02, 0.02, "k", false, false},
		"cents for dollars":    {0.005, 0.019, "k", true, true},
		"no free credits used": {0, 50, "k", true, false},
		"EzCV AI off":          {5, 0, "k", false, true},
		"no EzCV AI at all":    {0, 0, "", false, false},
	} {
		t.Run(name, func(t *testing.T) {
			logs := startupLogs(t, func(c *config.Config) {
				c.GeminiAPIKey, c.EzCVAITrialBudgetUSD, c.EzCVAITotalBudgetUSD = tc.key, tc.trial, tc.total
			})
			if strings.Contains(logs, "EZCV_AI_TRIAL_BUDGET_USD") != tc.trialWarned || strings.Contains(logs, "EZCV_AI_TOTAL_BUDGET_USD") != tc.totalWarned {
				t.Errorf("want trial %v, total %v: %s", tc.trialWarned, tc.totalWarned, logs)
			}
		})
	}
}

func TestSiteForEmails(t *testing.T) {
	for _, tc := range []struct{ env, origin, want string }{
		{"production", "https://ezcv.app", "https://ezcv.app"},
		{"development", "http://localhost:3000", "http://localhost:3000"},
		// The default, when nobody set it.
		{"production", "http://localhost:3000", ""},
		{"staging", "http://127.0.0.1:3000", ""},
		{"production", "ezcv.app", ""},
	} {
		if got := siteForEmails(config.Config{AppEnv: tc.env, FrontendOrigin: tc.origin}); got != tc.want {
			t.Errorf("%s %s: %q, want %q", tc.env, tc.origin, got, tc.want)
		}
	}
}

// Each donation would then be a transfer without an order, for the owner to look at.
func TestNewRouter_WarnsAboutOneAccountForBoth(t *testing.T) {
	const account = "0123456789"
	for name, tc := range map[string]struct {
		payment, donation string
		want              int
	}{
		"the same":       {account, account, 1},
		"two accounts":   {account, "9876543210", 0},
		"donations only": {"", account, 0},
		"payments only":  {account, "", 0},
	} {
		t.Run(name, func(t *testing.T) {
			logs := startupLogs(t, func(c *config.Config) {
				c.SePayWebhookSecret, c.PaymentBank, c.PaymentAccount, c.PaymentHolder = "whsec", "MBBank", tc.payment, "A"
				c.DonateBank, c.DonateAccount, c.DonateHolder = "MBBank", tc.donation, "A"
			})
			if got := strings.Count(logs, "DONATE_ACCOUNT is also PAYMENT_ACCOUNT"); got != tc.want {
				t.Errorf("%d warnings, want %d: %s", got, tc.want, logs)
			}
			if strings.Contains(logs, account) {
				t.Error("the log holds the account")
			}
		})
	}
}
