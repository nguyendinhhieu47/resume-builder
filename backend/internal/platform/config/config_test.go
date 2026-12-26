package config

import (
	"os"
	"strings"
	"testing"
)

func TestLoadRejectsInsecureJWTSecretInProduction(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("DATABASE_URL", "postgres://postgres.proj:pw@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres")
	t.Setenv("JWT_SECRET", "")

	if _, err := Load(); err == nil {
		t.Fatal("expected error when JWT_SECRET is default/empty in production, got nil")
	}

	t.Setenv("JWT_SECRET", "too-short")
	if _, err := Load(); err == nil {
		t.Fatal("expected error when JWT_SECRET is shorter than 32 chars in production, got nil")
	}

	t.Setenv("JWT_SECRET", "0123456789abcdef0123456789abcdef-strong-secret")
	t.Setenv("CRON_SECRET", "cron-secret-0123456789")
	cfg, err := Load()
	if err != nil {
		t.Fatalf("expected valid production config, got error: %v", err)
	}
	if cfg.AppEnv != "production" {
		t.Fatalf("expected AppEnv=production, got %s", cfg.AppEnv)
	}
}

func TestLoad_AppEnvMayBeMissingOnlyWithALocalDatabase(t *testing.T) {
	t.Setenv("APP_ENV", " ")
	for url, isFine := range map[string]bool{
		"": true,
		"postgres://ezcv:ezcv_secret@localhost:5432/ezcv":                       true,
		"postgres://postgres.proj:pw@aws-0-x.pooler.supabase.com:6543/postgres": false,
	} {
		t.Setenv("DATABASE_URL", url)
		cfg, err := Load()
		if (err == nil) != isFine || (isFine && cfg.AppEnv != "development") {
			t.Errorf("DATABASE_URL %q: APP_ENV = %q, err = %v", url, cfg.AppEnv, err)
		}
	}
}

func TestLoadAppEnvValidation(t *testing.T) {
	t.Setenv("APP_ENV", "qa")
	if _, err := Load(); err == nil {
		t.Fatal("expected error for unknown APP_ENV")
	}

	t.Setenv("APP_ENV", "staging")
	t.Setenv("JWT_SECRET", "0123456789abcdef0123456789abcdef-strong-secret")
	t.Setenv("DATABASE_URL", "postgres://ezcv:ezcv_secret@localhost:5432/ezcv?sslmode=disable")
	if _, err := Load(); err == nil {
		t.Fatal("expected error when staging points to a local database")
	}

	t.Setenv("DATABASE_URL", "postgres://postgres.stg:pw@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres")
	t.Setenv("CRON_SECRET", "cron-secret-0123456789")
	cfg, err := Load()
	if err != nil {
		t.Fatalf("expected valid staging config, got %v", err)
	}
	if cfg.AppEnv != "staging" {
		t.Fatalf("expected AppEnv=staging, got %s", cfg.AppEnv)
	}
}

func TestLoadSupabaseDatabaseSettings(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("DATABASE_URL", "postgres://postgres.proj:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres")
	t.Setenv("DATABASE_DIRECT_URL", "postgres://postgres.proj:pw@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres")
	t.Setenv("AUTO_MIGRATE", "false")
	t.Setenv("DB_MAX_CONNS", "15")
	t.Setenv("DB_MIN_CONNS", "2")
	t.Setenv("DB_QUERY_EXEC_MODE", "simple_protocol")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("unexpected error loading config: %v", err)
	}
	if cfg.DatabaseDirectURL == "" {
		t.Fatal("expected DatabaseDirectURL to be loaded")
	}
	if cfg.AutoMigrate {
		t.Fatal("expected AutoMigrate=false")
	}
	if cfg.DBMaxConns != 15 || cfg.DBMinConns != 2 {
		t.Fatalf("expected pool bounds 15/2, got %d/%d", cfg.DBMaxConns, cfg.DBMinConns)
	}
	if cfg.DBQueryExecMode != "simple_protocol" {
		t.Fatalf("expected DBQueryExecMode=simple_protocol, got %s", cfg.DBQueryExecMode)
	}

	t.Setenv("DB_QUERY_EXEC_MODE", "invalid_mode")
	if _, err := Load(); err == nil {
		t.Fatal("expected error for invalid DB_QUERY_EXEC_MODE, got nil")
	}
}

func TestLoadAutoMigrateDefaultsFalse(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("AUTO_MIGRATE", "")
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.AutoMigrate {
		t.Fatal("expected AutoMigrate default false")
	}

	t.Setenv("AUTO_MIGRATE", "true")
	if cfg, err = Load(); err != nil || !cfg.AutoMigrate {
		t.Fatalf("expected AutoMigrate=true, got %v (err %v)", cfg.AutoMigrate, err)
	}
}

func TestMigrationDatabaseURL(t *testing.T) {
	cfg := Config{DatabaseURL: "postgres://pooled", DatabaseDirectURL: ""}
	if got := cfg.MigrationDatabaseURL(); got != "postgres://pooled" {
		t.Fatalf("without DATABASE_DIRECT_URL: got %q, want DATABASE_URL", got)
	}
	cfg.DatabaseDirectURL = "postgres://direct"
	if got := cfg.MigrationDatabaseURL(); got != "postgres://direct" {
		t.Fatalf("with DATABASE_DIRECT_URL: got %q, want it", got)
	}
}

func TestLoadOriginsAndProxyTrust(t *testing.T) {
	t.Setenv("FRONTEND_ORIGIN", "https://ezcv.app")
	t.Setenv("ALLOWED_ORIGINS", "")
	t.Setenv("TRUST_PROXY_HEADERS", "")
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if len(cfg.AllowedOrigins) != 1 || cfg.AllowedOrigins[0] != "https://ezcv.app" {
		t.Fatalf("expected AllowedOrigins to default to FRONTEND_ORIGIN, got %v", cfg.AllowedOrigins)
	}
	if cfg.TrustProxyHeaders {
		t.Fatal("expected TrustProxyHeaders default false")
	}

	t.Setenv("ALLOWED_ORIGINS", " https://a.example , https://b.example,")
	t.Setenv("TRUST_PROXY_HEADERS", "true")
	cfg, err = Load()
	if err != nil {
		t.Fatal(err)
	}
	if len(cfg.AllowedOrigins) != 2 || cfg.AllowedOrigins[1] != "https://b.example" || !cfg.TrustProxyHeaders {
		t.Fatalf("unexpected parse: %v trust=%v", cfg.AllowedOrigins, cfg.TrustProxyHeaders)
	}
}

func TestLoad_InvalidIntFails(t *testing.T) {
	for _, key := range []string{"DB_MAX_CONNS", "DB_MIN_CONNS"} {
		t.Run(key, func(t *testing.T) {
			t.Setenv(key, "abc")
			if _, err := Load(); err == nil {
				t.Fatalf("expected error for malformed %s", key)
			}
		})
	}
}

func TestLoad_InvalidBoolFails(t *testing.T) {
	for _, key := range []string{"AUTO_MIGRATE", "TRUST_PROXY_HEADERS"} {
		t.Run(key, func(t *testing.T) {
			t.Setenv(key, "maybe")
			if _, err := Load(); err == nil {
				t.Fatalf("expected error for malformed %s", key)
			}
		})
	}
}

func TestLoad_InvalidPortFails(t *testing.T) {
	t.Setenv("PORT", "eighty")
	if _, err := Load(); err == nil {
		t.Fatal("expected error for malformed PORT")
	}
}

func TestLoad_ServerlessPoolDefaults(t *testing.T) {
	t.Setenv("DB_MAX_CONNS", "")
	t.Setenv("DB_MIN_CONNS", "")
	t.Setenv("AUTO_MIGRATE", "")
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.DBMaxConns != 3 || cfg.DBMinConns != 0 {
		t.Fatalf("pool defaults = %d/%d, want 3/0", cfg.DBMaxConns, cfg.DBMinConns)
	}
	if cfg.AutoMigrate {
		t.Fatal("AutoMigrate must default to false")
	}
}

func TestLoadCronSecret(t *testing.T) {
	t.Setenv("JWT_SECRET", "0123456789abcdef0123456789abcdef-strong-secret")
	t.Setenv("DATABASE_URL", "postgres://postgres.proj:pw@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres")

	for _, appEnv := range []string{"staging", "production"} {
		t.Setenv("APP_ENV", appEnv)
		t.Setenv("CRON_SECRET", "")
		if _, err := Load(); err == nil {
			t.Fatalf("%s: expected error when CRON_SECRET is unset", appEnv)
		}
		t.Setenv("CRON_SECRET", "short-secret")
		if _, err := Load(); err == nil {
			t.Fatalf("%s: expected error when CRON_SECRET is shorter than 16 chars", appEnv)
		}
		t.Setenv("CRON_SECRET", "  0123456789abcdef  ")
		cfg, err := Load()
		if err != nil {
			t.Fatalf("%s: expected valid config, got %v", appEnv, err)
		}
		if cfg.CronSecret != "0123456789abcdef" {
			t.Fatalf("%s: CronSecret = %q, want trimmed value", appEnv, cfg.CronSecret)
		}
	}

	t.Setenv("APP_ENV", "development")
	t.Setenv("CRON_SECRET", "")
	cfg, err := Load()
	if err != nil {
		t.Fatalf("development must not require CRON_SECRET: %v", err)
	}
	if cfg.CronSecret != "" {
		t.Fatalf("CronSecret = %q, want empty", cfg.CronSecret)
	}
}

// productionEnvWithoutAPISecrets is what the compose `migrate` service passes:
// the database settings, without JWT_SECRET or CRON_SECRET.
func productionEnvWithoutAPISecrets(t *testing.T) {
	t.Helper()
	t.Setenv("APP_ENV", "production")
	t.Setenv("DATABASE_URL", "postgres://postgres.proj:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres")
	t.Setenv("DATABASE_DIRECT_URL", "postgres://postgres.proj:pw@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres")
	t.Setenv("JWT_SECRET", "")
	t.Setenv("CRON_SECRET", "")
}

func TestLoadDatabase_IgnoresAPIOnlySettings(t *testing.T) {
	productionEnvWithoutAPISecrets(t)

	if _, err := Load(); err == nil {
		t.Fatal("Load must keep rejecting a production config without API secrets")
	}
	db, err := LoadDatabase()
	if err != nil {
		t.Fatalf("LoadDatabase must not require API-only settings: %v", err)
	}
	if db.AppEnv != "production" {
		t.Fatalf("AppEnv = %q, want production", db.AppEnv)
	}
	if got, want := db.MigrationDatabaseURL(), os.Getenv("DATABASE_DIRECT_URL"); got != want {
		t.Fatalf("MigrationDatabaseURL = %q, want DATABASE_DIRECT_URL %q", got, want)
	}
}

func TestLoadDatabase_Validation(t *testing.T) {
	productionEnvWithoutAPISecrets(t)
	t.Setenv("DATABASE_DIRECT_URL", "")
	t.Setenv("DATABASE_URL", "postgres://ezcv:ezcv_secret@localhost:5432/ezcv?sslmode=disable")
	if _, err := LoadDatabase(); err == nil {
		t.Fatal("expected error when production points DATABASE_URL at a local database")
	}

	t.Setenv("APP_ENV", "qa")
	if _, err := LoadDatabase(); err == nil {
		t.Fatal("expected error for unknown APP_ENV")
	}

	t.Setenv("APP_ENV", "")
	t.Setenv("DATABASE_URL", "")
	db, err := LoadDatabase()
	if err != nil {
		t.Fatal(err)
	}
	if db.AppEnv != "development" || db.MigrationDatabaseURL() != defaultDatabaseURL {
		t.Fatalf("unexpected development defaults: %+v", db)
	}
}

func TestLoadPort(t *testing.T) {
	productionEnvWithoutAPISecrets(t)
	t.Setenv("PORT", "")
	port, err := LoadPort()
	if err != nil || port != "8080" {
		t.Fatalf("LoadPort() = %q, %v; want 8080 without API settings", port, err)
	}
	t.Setenv("PORT", " 9090 ")
	if port, err = LoadPort(); err != nil || port != "9090" {
		t.Fatalf("LoadPort() = %q, %v; want 9090", port, err)
	}
	t.Setenv("PORT", "eighty")
	if _, err = LoadPort(); err == nil {
		t.Fatal("expected error for malformed PORT")
	}
}

func TestLoadVercelAutomationBypassSecret(t *testing.T) {
	t.Setenv("VERCEL_AUTOMATION_BYPASS_SECRET", "  bypass-0123  ")
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.VercelAutomationBypassSecret != "bypass-0123" {
		t.Fatalf("VercelAutomationBypassSecret = %q, want trimmed value", cfg.VercelAutomationBypassSecret)
	}
}

func TestLoadEmailSettings(t *testing.T) {
	t.Setenv("EMAIL_DRIVER", " SMTP ")
	t.Setenv("RESEND_API_KEY", " re_key ")
	t.Setenv("SMTP_HOST", " smtp.ezcv.test ")
	t.Setenv("SMTP_USERNAME", " user ")
	t.Setenv("SMTP_PASSWORD", " abcd efgh ")
	t.Setenv("EMAIL_FROM", " EzCV <no-reply@ezcv.test> ")
	t.Setenv("SUPPORT_EMAIL", " help@ezcv.test ")
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.ResendAPIKey != "re_key" || cfg.EmailFrom != "EzCV <no-reply@ezcv.test>" || cfg.SupportEmail != "help@ezcv.test" {
		t.Fatalf("got %q %q %q", cfg.ResendAPIKey, cfg.EmailFrom, cfg.SupportEmail)
	}
	if cfg.EmailDriver != "smtp" || cfg.SMTPHost != "smtp.ezcv.test" || cfg.SMTPPort != 587 || cfg.SMTPUsername != "user" || cfg.SMTPPassword != "abcd efgh" {
		t.Fatalf("got %q %q %d %q", cfg.EmailDriver, cfg.SMTPHost, cfg.SMTPPort, cfg.SMTPUsername)
	}

	// Blank values (compose passes "${VAR:-}") mean "not configured".
	t.Setenv("EMAIL_DRIVER", " ")
	t.Setenv("SMTP_PORT", "")
	t.Setenv("EMAIL_FROM", "")
	if cfg, err = Load(); err != nil || cfg.EmailDriver != "" || cfg.SMTPPort != 587 || cfg.EmailFrom != "" {
		t.Fatalf("blank settings: %+v, %v", cfg, err)
	}
}

func TestLoadEmailDriverAndSenderGoTogether(t *testing.T) {
	for _, half := range [][2]string{{"resend", ""}, {"", "no-reply@ezcv.test"}} {
		t.Setenv("EMAIL_DRIVER", half[0])
		t.Setenv("EMAIL_FROM", half[1])
		_, err := Load()
		if err == nil || !strings.Contains(err.Error(), "EMAIL_DRIVER") || !strings.Contains(err.Error(), "EMAIL_FROM") {
			t.Fatalf("%v: err = %v", half, err)
		}
	}
}

func TestLoadEmailFromMustBeASender(t *testing.T) {
	t.Setenv("EMAIL_DRIVER", "resend")
	for _, ok := range []string{"no-reply@ezcv.test", "EzCV <no-reply@ezcv.test>", `"EzCV, Hỗ trợ" <no-reply@ezcv.test>`} {
		t.Setenv("EMAIL_FROM", ok)
		if _, err := Load(); err != nil {
			t.Errorf("%q: %v", ok, err)
		}
	}
	for _, bad := range []string{"EzCV", "EzCV <no-reply@<ezcv.test>>", "EzCV no-reply@ezcv.test", `"EzCV <no-reply@ezcv.test>"`, "a@ezcv.test, b@ezcv.test"} {
		t.Setenv("EMAIL_FROM", bad)
		_, err := Load()
		if err == nil || !strings.Contains(err.Error(), "EMAIL_FROM") || strings.Contains(err.Error(), "ezcv.test") {
			t.Errorf("%q: err = %v, want one that names the setting and not its value", bad, err)
		}
	}
}

func TestLoadEmailDailyCodeLimit(t *testing.T) {
	for raw, want := range map[string]int{"": 80, "1": 1, "5000": 5000} {
		t.Setenv("EMAIL_DAILY_CODE_LIMIT", raw)
		if cfg, err := Load(); err != nil || cfg.EmailDailyCodeLimit != want {
			t.Errorf("%q = %d, %v; want %d", raw, cfg.EmailDailyCodeLimit, err, want)
		}
	}
	for _, bad := range []string{"0", "-1", "many", "2.5"} {
		t.Setenv("EMAIL_DAILY_CODE_LIMIT", bad)
		if _, err := Load(); err == nil {
			t.Errorf("%q was accepted", bad)
		}
	}
}

func TestLoadEzCVAISettings(t *testing.T) {
	names := []string{"EZCV_AI_MODEL", "EZCV_AI_INPUT_USD_PER_MTOK", "EZCV_AI_OUTPUT_USD_PER_MTOK",
		"EZCV_AI_TRIAL_BUDGET_USD", "EZCV_AI_TOTAL_BUDGET_USD", "EZCV_AI_UNLIMITED"}
	for _, name := range names {
		t.Setenv(name, "") // compose passes "${VAR:-}"
	}
	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.EzCVAIModel != "gemini-3.5-flash-lite" || cfg.EzCVAIUnlimited ||
		MicroUSD(cfg.EzCVAIInputUSDPerMTok) != 300_000 || MicroUSD(cfg.EzCVAIOutputUSDPerMTok) != 2_500_000 ||
		MicroUSD(cfg.EzCVAITrialBudgetUSD) != 5_000_000 || MicroUSD(cfg.EzCVAITotalBudgetUSD) != 50_000_000 {
		t.Fatalf("defaults = %+v", cfg)
	}

	for i, value := range []string{" other-model ", "0.1", "0.4", "0", "12.34", "true"} {
		t.Setenv(names[i], value)
	}
	if cfg, err = Load(); err != nil {
		t.Fatal(err)
	}
	if cfg.EzCVAIModel != "other-model" || !cfg.EzCVAIUnlimited ||
		MicroUSD(cfg.EzCVAIInputUSDPerMTok) != 100_000 || MicroUSD(cfg.EzCVAIOutputUSDPerMTok) != 400_000 ||
		cfg.EzCVAITrialBudgetUSD != 0 || MicroUSD(cfg.EzCVAITotalBudgetUSD) != 12_340_000 {
		t.Fatalf("settings = %+v", cfg)
	}
}

// A price of zero would make every budget endless; NaN fits no comparison.
func TestLoadEzCVAISettings_Refused(t *testing.T) {
	for name, values := range map[string][]string{
		"EZCV_AI_INPUT_USD_PER_MTOK":  {"0", "-1", "NaN", "Inf", "1000001", "cheap"},
		"EZCV_AI_OUTPUT_USD_PER_MTOK": {"0", "-1", "NaN"},
		"EZCV_AI_TRIAL_BUDGET_USD":    {"-1", "NaN", "Inf"},
		"EZCV_AI_TOTAL_BUDGET_USD":    {"-0.01", "NaN", "1e18", "5 USD"},
		"EZCV_AI_UNLIMITED":           {"maybe"},
	} {
		for _, value := range values {
			t.Run(name+"="+value, func(t *testing.T) {
				t.Setenv(name, value)
				if _, err := Load(); err == nil {
					t.Fatal("accepted")
				}
			})
		}
	}
}

func TestLoadSalesPaused(t *testing.T) {
	for value, want := range map[string]bool{"": false, "false": false, "true": true} {
		t.Setenv("EZCV_SALES_PAUSED", value) // compose passes "${VAR:-}"
		if cfg, err := Load(); err != nil || cfg.SalesPaused != want {
			t.Errorf("%q = %v, %v", value, cfg.SalesPaused, err)
		}
	}
	t.Setenv("EZCV_SALES_PAUSED", "maybe")
	if _, err := Load(); err == nil {
		t.Error("accepted a value that is neither")
	}
}

func TestLoadDonationSettings(t *testing.T) {
	set := func(bank, account, holder string) {
		t.Setenv("DONATE_BANK", bank)
		t.Setenv("DONATE_ACCOUNT", account)
		t.Setenv("DONATE_HOLDER", holder)
	}
	set("", " ", "")
	if cfg, err := Load(); err != nil || cfg.DonateAccount != "" {
		t.Fatalf("none = %q, %v", cfg.DonateAccount, err)
	}
	set(" MBBank ", " 0123 456 789 ", " NGUYEN VAN A ")
	if cfg, err := Load(); err != nil || cfg.DonateBank != "MBBank" || cfg.DonateAccount != "0123456789" || cfg.DonateHolder != "NGUYEN VAN A" || cfg.PaymentConfigured() {
		t.Fatalf("all = %q %q %q, %v", cfg.DonateBank, cfg.DonateAccount, cfg.DonateHolder, err)
	}
	for name, v := range map[string][3]string{
		"DONATE_BANK": {"", "0123", "A"}, "DONATE_ACCOUNT": {"MBBank", " ", "A"}, "DONATE_HOLDER": {"MBBank", "0123", ""},
	} {
		set(v[0], v[1], v[2])
		if _, err := Load(); err == nil || !strings.HasSuffix(err.Error(), "missing: "+name) {
			t.Errorf("without %s: %v", name, err)
		}
	}
}

func TestLoadPaymentSettings(t *testing.T) {
	set := func(secret, bank, account, holder, support string) {
		t.Setenv("SEPAY_WEBHOOK_SECRET", secret)
		t.Setenv("PAYMENT_BANK", bank)
		t.Setenv("PAYMENT_ACCOUNT", account)
		t.Setenv("PAYMENT_HOLDER", holder)
		t.Setenv("SUPPORT_EMAIL", support)
	}
	set("", " ", "", "", "")
	t.Setenv("SEPAY_API_TOKEN", " token ")
	if cfg, err := Load(); err != nil || cfg.PaymentConfigured() || cfg.SePayAPIToken != "token" {
		t.Fatalf("none = %+v, %v", cfg.PaymentConfigured(), err)
	}
	set(" whsec ", "MBBank", " 0123 456 789 ", "NGUYEN VAN A", "")
	cfg, err := Load()
	if err != nil || !cfg.PaymentConfigured() || cfg.SePayWebhookSecret != "whsec" || cfg.PaymentAccount != "0123456789" || cfg.PaymentBank != "MBBank" || cfg.PaymentHolder != "NGUYEN VAN A" {
		t.Fatalf("all = %v, %v", cfg.PaymentConfigured(), err)
	}
	for name, v := range map[string][4]string{
		"SEPAY_WEBHOOK_SECRET": {"", "MBBank", "0123", "A"}, "PAYMENT_BANK": {"whsec", "", "0123", "A"},
		"PAYMENT_ACCOUNT": {"whsec", "MBBank", " ", "A"}, "PAYMENT_HOLDER": {"whsec", "MBBank", "0123", ""},
	} {
		set(v[0], v[1], v[2], v[3], "")
		if _, err := Load(); err == nil || !strings.Contains(err.Error(), name) || strings.Contains(err.Error(), "whsec") {
			t.Errorf("without %s: %v", name, err)
		}
	}
	for bank, want := range map[string]bool{"VietinBank": true, "vietin bank": true, "ICB": true, "970415": true, "MBBank": false, "Vietcombank": false} {
		if got := (Config{PaymentBank: bank}).PaymentNeedsSEVQR(); got != want {
			t.Errorf("%s needs SEVQR: %v", bank, got)
		}
	}
	// Mail about lost money goes to this address, so it has to be one.
	for support, ok := range map[string]bool{"help@ezcv.test": true, "ask us": false, "EzCV <help@ezcv.test>": false} {
		set("whsec", "MBBank", "0123", "A", support)
		if _, err := Load(); (err == nil) != ok {
			t.Errorf("SUPPORT_EMAIL %q: %v", support, err)
		}
	}
}
