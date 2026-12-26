package config

import (
	"errors"
	"fmt"
	"math"
	"net/mail"
	"strconv"
	"strings"

	"github.com/caarlos0/env/v11"
)

//nolint:gosec // dev-only placeholder; production startup validation rejects it
const insecureDefaultJWTSecret = "dev-insecure-jwt-secret-change-in-production-32b"

const (
	defaultPort = "8080"
	//nolint:gosec // local docker-compose database; staging/production reject local database URLs
	defaultDatabaseURL = "postgres://ezcv:ezcv_secret@localhost:5432/ezcv?sslmode=disable"
)

type Config struct {
	AppEnv               string   `env:"APP_ENV"`
	Port                 string   `env:"PORT" envDefault:"8080"`
	DatabaseURL          string   `env:"DATABASE_URL" envDefault:"postgres://ezcv:ezcv_secret@localhost:5432/ezcv?sslmode=disable"`
	DatabaseDirectURL    string   `env:"DATABASE_DIRECT_URL"`
	AutoMigrate          bool     `env:"AUTO_MIGRATE" envDefault:"false"`
	DBMaxConns           int32    `env:"DB_MAX_CONNS" envDefault:"3"`
	DBMinConns           int32    `env:"DB_MIN_CONNS" envDefault:"0"`
	DBQueryExecMode      string   `env:"DB_QUERY_EXEC_MODE" envDefault:"auto"`
	JWTSecret            string   `env:"JWT_SECRET" envDefault:"dev-insecure-jwt-secret-change-in-production-32b"`
	FrontendOrigin       string   `env:"FRONTEND_ORIGIN" envDefault:"http://localhost:3000"`
	AllowedOrigins       []string `env:"ALLOWED_ORIGINS" envSeparator:","`
	TrustProxyHeaders    bool     `env:"TRUST_PROXY_HEADERS" envDefault:"false"`
	FrontendInternalURL  string   `env:"FRONTEND_INTERNAL_URL"`
	InternalRenderSecret string   `env:"INTERNAL_RENDER_SECRET"`
	// VercelAutomationBypassSecret is the Vercel system variable that exists
	// once "Protection Bypass for Automation" is enabled; the PDF render call
	// to FRONTEND_INTERNAL_URL sends it so protected preview deployments answer.
	VercelAutomationBypassSecret string `env:"VERCEL_AUTOMATION_BYPASS_SECRET"`
	CronSecret                   string `env:"CRON_SECRET"`
	OpenAIAPIKey                 string `env:"OPENAI_API_KEY"`
	GeminiAPIKey                 string `env:"GEMINI_API_KEY"`
	OllamaBaseURL                string `env:"OLLAMA_BASE_URL"`
	// EmailDriver picks who sends the emails: resend or smtp. Together with
	// EmailFrom it turns email on; set both or neither. The settings of a driver
	// that is not picked are ignored; platform/mail checks those of the one that is.
	EmailDriver  string `env:"EMAIL_DRIVER"`
	EmailFrom    string `env:"EMAIL_FROM"`
	ResendAPIKey string `env:"RESEND_API_KEY"`
	SMTPHost     string `env:"SMTP_HOST"`
	SMTPPort     int    `env:"SMTP_PORT" envDefault:"587"`
	SMTPUsername string `env:"SMTP_USERNAME"`
	SMTPPassword string `env:"SMTP_PASSWORD"`
	// EmailDailyCodeLimit is how many code emails the service sends per UTC day.
	EmailDailyCodeLimit int `env:"EMAIL_DAILY_CODE_LIMIT" envDefault:"80"`
	// SupportEmail is named in notice emails when set. Billing shows it to
	// buyers and sends the owner's mails there.
	SupportEmail string `env:"SUPPORT_EMAIL"`

	// EzCV AI runs on the owner's key above. The prices are what its model
	// costs per million tokens; the budgets are per calendar month in Vietnam.
	EzCVAIModel            string  `env:"EZCV_AI_MODEL" envDefault:"gemini-3.5-flash-lite"`
	EzCVAIInputUSDPerMTok  float64 `env:"EZCV_AI_INPUT_USD_PER_MTOK" envDefault:"0.30"`
	EzCVAIOutputUSDPerMTok float64 `env:"EZCV_AI_OUTPUT_USD_PER_MTOK" envDefault:"2.50"`
	EzCVAITrialBudgetUSD   float64 `env:"EZCV_AI_TRIAL_BUDGET_USD" envDefault:"5"`
	EzCVAITotalBudgetUSD   float64 `env:"EZCV_AI_TOTAL_BUDGET_USD" envDefault:"50"`
	// EzCVAIUnlimited opens EzCV AI to every session without credits, for
	// self-hosted copies. The total budget still holds.
	EzCVAIUnlimited bool `env:"EZCV_AI_UNLIMITED" envDefault:"false"`

	// Selling credits by bank transfer: set all four or none. SePay signs its
	// notifications with the secret; the account is where buyers send money.
	SePayWebhookSecret string `env:"SEPAY_WEBHOOK_SECRET"`
	PaymentBank        string `env:"PAYMENT_BANK"`
	PaymentAccount     string `env:"PAYMENT_ACCOUNT"`
	PaymentHolder      string `env:"PAYMENT_HOLDER"`
	// SePayAPIToken lets the maintenance job look for transfers no notification
	// came for.
	SePayAPIToken string `env:"SEPAY_API_TOKEN"`
	// SalesPaused stops new orders, while money for orders already made is still
	// taken in: removing the settings above would lose it.
	SalesPaused bool `env:"EZCV_SALES_PAUSED" envDefault:"false"`

	// The account for donations, shown while nothing is for sale: set all three
	// or none. Not the payment account, where each donation would be a transfer
	// without an order.
	DonateBank    string `env:"DONATE_BANK"`
	DonateAccount string `env:"DONATE_ACCOUNT"`
	DonateHolder  string `env:"DONATE_HOLDER"`
}

// PaymentConfigured is whether buyers can pay by bank transfer.
func (c Config) PaymentConfigured() bool { return c.PaymentAccount != "" }

// maxUSD is far above any sensible price or budget and safe in micro-USD.
const maxUSD = 1_000_000

// MicroUSD turns dollars into whole micro-USD, the unit AI cost is counted in.
func MicroUSD(usd float64) int64 { return int64(math.Round(usd * 1_000_000)) }

// Database is the subset of the configuration `ezcv migrate` needs. It does
// not read or validate API-only settings (JWT_SECRET, CRON_SECRET, ...), so a
// one-shot migration job runs with only the database variables.
type Database struct {
	AppEnv            string `env:"APP_ENV" envDefault:"development"`
	DatabaseURL       string `env:"DATABASE_URL" envDefault:"postgres://ezcv:ezcv_secret@localhost:5432/ezcv?sslmode=disable"`
	DatabaseDirectURL string `env:"DATABASE_DIRECT_URL"`
}

// Load reads the full API configuration from the environment and applies the
// strict staging/production checks. Malformed numbers and booleans are errors
// rather than silent fallbacks.
func Load() (Config, error) {
	var cfg Config
	if err := env.Parse(&cfg); err != nil {
		return Config{}, fmt.Errorf("parse environment: %w", err)
	}

	cfg.DBQueryExecMode = strings.ToLower(strings.TrimSpace(cfg.DBQueryExecMode))
	cfg.FrontendOrigin = strings.TrimSpace(cfg.FrontendOrigin)
	cfg.FrontendInternalURL = strings.TrimSpace(cfg.FrontendInternalURL)
	cfg.InternalRenderSecret = strings.TrimSpace(cfg.InternalRenderSecret)
	cfg.VercelAutomationBypassSecret = strings.TrimSpace(cfg.VercelAutomationBypassSecret)
	cfg.CronSecret = strings.TrimSpace(cfg.CronSecret)
	cfg.OpenAIAPIKey = strings.TrimSpace(cfg.OpenAIAPIKey)
	cfg.GeminiAPIKey = strings.TrimSpace(cfg.GeminiAPIKey)
	cfg.OllamaBaseURL = strings.TrimSpace(cfg.OllamaBaseURL)
	if err := cfg.normalizeEmail(); err != nil {
		return Config{}, err
	}
	if cfg.EzCVAIModel = strings.TrimSpace(cfg.EzCVAIModel); cfg.EzCVAIModel == "" {
		cfg.EzCVAIModel = "gemini-3.5-flash-lite"
	}
	if err := cfg.validateEzCVAI(); err != nil {
		return Config{}, err
	}
	if err := cfg.normalizePayment(); err != nil {
		return Config{}, err
	}
	if err := cfg.normalizeDonation(); err != nil {
		return Config{}, err
	}

	port, err := normalizePort(cfg.Port)
	if err != nil {
		return Config{}, err
	}
	cfg.Port = port

	// Without APP_ENV the strict checks below are skipped, and everyone knows the
	// default JWT secret. That must not happen to a deployment that forgot it.
	if strings.TrimSpace(cfg.AppEnv) == "" && cfg.DatabaseURL != "" && !isLocalDatabase(cfg.DatabaseURL) {
		return Config{}, errors.New("APP_ENV must be set (development, staging or production) when DATABASE_URL is not a local database")
	}
	db := Database{AppEnv: cfg.AppEnv, DatabaseURL: cfg.DatabaseURL, DatabaseDirectURL: cfg.DatabaseDirectURL}
	if err := db.normalize(); err != nil {
		return Config{}, err
	}
	cfg.AppEnv, cfg.DatabaseURL, cfg.DatabaseDirectURL = db.AppEnv, db.DatabaseURL, db.DatabaseDirectURL

	// Variables that are set but blank (compose passes "${VAR:-}") fall back to
	// their defaults, as they always have.
	if cfg.JWTSecret = strings.TrimSpace(cfg.JWTSecret); cfg.JWTSecret == "" {
		cfg.JWTSecret = insecureDefaultJWTSecret
	}
	if cfg.DBQueryExecMode == "" {
		cfg.DBQueryExecMode = "auto"
	}
	if cfg.FrontendOrigin == "" {
		cfg.FrontendOrigin = "http://localhost:3000"
	}
	cfg.AllowedOrigins = trimList(cfg.AllowedOrigins)
	if len(cfg.AllowedOrigins) == 0 {
		cfg.AllowedOrigins = []string{cfg.FrontendOrigin}
	}
	if cfg.FrontendInternalURL == "" {
		cfg.FrontendInternalURL = cfg.FrontendOrigin
	}

	switch cfg.DBQueryExecMode {
	case "auto", "simple_protocol", "exec", "cache_statement":
	default:
		return Config{}, fmt.Errorf("invalid DB_QUERY_EXEC_MODE %q: must be one of auto, simple_protocol, exec, cache_statement", cfg.DBQueryExecMode)
	}

	if isStrictEnv(cfg.AppEnv) {
		if cfg.JWTSecret == insecureDefaultJWTSecret || len(cfg.JWTSecret) < 32 {
			return Config{}, fmt.Errorf("JWT_SECRET must be explicitly set to at least 32 characters in %s", cfg.AppEnv)
		}
		if len(cfg.CronSecret) < 16 {
			return Config{}, fmt.Errorf("CRON_SECRET must be set to at least 16 characters in %s", cfg.AppEnv)
		}
	}

	return cfg, nil
}

func (c *Config) normalizeEmail() error {
	c.EmailDriver = strings.ToLower(strings.TrimSpace(c.EmailDriver))
	for _, s := range []*string{&c.EmailFrom, &c.SupportEmail, &c.ResendAPIKey, &c.SMTPHost, &c.SMTPUsername, &c.SMTPPassword} {
		*s = strings.TrimSpace(*s)
	}
	if (c.EmailDriver == "") != (c.EmailFrom == "") {
		return errors.New("EMAIL_DRIVER and EMAIL_FROM must be set together")
	}
	if c.EmailFrom != "" {
		// The parser's own message quotes the value, so it is left out.
		if _, err := mail.ParseAddress(c.EmailFrom); err != nil {
			return errors.New("EMAIL_FROM must be one address, or a name and an address: Name <address>")
		}
	}
	if c.EmailDailyCodeLimit < 1 {
		return fmt.Errorf("EMAIL_DAILY_CODE_LIMIT must be at least 1, got %d", c.EmailDailyCodeLimit)
	}
	return nil
}

// validateEzCVAI refuses what would switch the budgets off: a price below one
// micro-USD, and values that are no number, which fit every comparison or none.
func (c Config) validateEzCVAI() error {
	for _, price := range []struct {
		name string
		usd  float64
	}{
		{"EZCV_AI_INPUT_USD_PER_MTOK", c.EzCVAIInputUSDPerMTok},
		{"EZCV_AI_OUTPUT_USD_PER_MTOK", c.EzCVAIOutputUSDPerMTok},
	} {
		if !(price.usd >= 0.000001 && price.usd <= maxUSD) {
			return fmt.Errorf("%s must be above 0 and at most %d, got %v", price.name, maxUSD, price.usd)
		}
	}
	for _, budget := range []struct {
		name string
		usd  float64
	}{
		{"EZCV_AI_TRIAL_BUDGET_USD", c.EzCVAITrialBudgetUSD},
		{"EZCV_AI_TOTAL_BUDGET_USD", c.EzCVAITotalBudgetUSD},
	} {
		if !(budget.usd >= 0 && budget.usd <= maxUSD) {
			return fmt.Errorf("%s must be between 0 and %d, got %v", budget.name, maxUSD, budget.usd)
		}
	}
	return nil
}

// PaymentNeedsSEVQR is true for VietinBank, which passes a transfer on to SePay
// only when its text holds the word SEVQR.
func (c Config) PaymentNeedsSEVQR() bool {
	switch strings.ToLower(strings.ReplaceAll(c.PaymentBank, " ", "")) {
	case "vietinbank", "icb", "ctg", "970415":
		return true
	}
	return false
}

type setting struct {
	name  string
	value *string
}

// allOrNone trims settings that only work together, and reports whether they
// are set. Some of them without the others is an error that names the rest.
func allOrNone(settings []setting) (bool, error) {
	var names, missing []string
	for _, s := range settings {
		names = append(names, s.name)
		if *s.value = strings.TrimSpace(*s.value); *s.value == "" {
			missing = append(missing, s.name)
		}
	}
	if len(missing) == 0 {
		return true, nil
	}
	if len(missing) == len(settings) {
		return false, nil
	}
	last := len(names) - 1
	return false, fmt.Errorf("%s and %s must be set together; missing: %s", strings.Join(names[:last], ", "), names[last], strings.Join(missing, ", "))
}

func (c *Config) normalizeDonation() error {
	c.DonateAccount = strings.ReplaceAll(c.DonateAccount, " ", "")
	_, err := allOrNone([]setting{
		{"DONATE_BANK", &c.DonateBank},
		{"DONATE_ACCOUNT", &c.DonateAccount},
		{"DONATE_HOLDER", &c.DonateHolder},
	})
	return err
}

// normalizePayment refuses half a set of payment settings: people could pay
// without getting anything.
func (c *Config) normalizePayment() error {
	c.SePayAPIToken = strings.TrimSpace(c.SePayAPIToken)
	c.PaymentAccount = strings.ReplaceAll(c.PaymentAccount, " ", "") // often written in groups
	isSet, err := allOrNone([]setting{
		{"SEPAY_WEBHOOK_SECRET", &c.SePayWebhookSecret},
		{"PAYMENT_BANK", &c.PaymentBank},
		{"PAYMENT_ACCOUNT", &c.PaymentAccount},
		{"PAYMENT_HOLDER", &c.PaymentHolder},
	})
	if err != nil || !isSet {
		return err
	}
	// Mails about money that needs attention go there.
	if c.SupportEmail != "" {
		if a, err := mail.ParseAddress(c.SupportEmail); err != nil || a.Address != c.SupportEmail {
			return errors.New("SUPPORT_EMAIL must be one plain email address when payments are set up")
		}
	}
	return nil
}

// LoadDatabase reads only what `ezcv migrate` needs (APP_ENV, DATABASE_URL,
// DATABASE_DIRECT_URL), with the same defaults and the same "no local database
// in staging/production" check as Load. API-only settings are not required.
func LoadDatabase() (Database, error) {
	var db Database
	if err := env.Parse(&db); err != nil {
		return Database{}, fmt.Errorf("parse environment: %w", err)
	}
	if err := db.normalize(); err != nil {
		return Database{}, err
	}
	return db, nil
}

// LoadPort reads only PORT (default 8080), for `ezcv healthcheck`.
func LoadPort() (string, error) {
	var p struct {
		Port string `env:"PORT" envDefault:"8080"`
	}
	if err := env.Parse(&p); err != nil {
		return "", fmt.Errorf("parse environment: %w", err)
	}
	return normalizePort(p.Port)
}

// MigrationDatabaseURL is the connection string migrations run on:
// DATABASE_DIRECT_URL when set (a session-capable connection that can hold the
// migration advisory lock), else DATABASE_URL.
func (c Config) MigrationDatabaseURL() string {
	return Database{DatabaseURL: c.DatabaseURL, DatabaseDirectURL: c.DatabaseDirectURL}.MigrationDatabaseURL()
}

// MigrationDatabaseURL is DATABASE_DIRECT_URL when set, else DATABASE_URL.
func (d Database) MigrationDatabaseURL() string {
	if d.DatabaseDirectURL != "" {
		return d.DatabaseDirectURL
	}
	return d.DatabaseURL
}

// normalize trims the values, applies the defaults to blank ones and validates
// APP_ENV and, in staging/production, that DATABASE_URL is not a local database.
func (d *Database) normalize() error {
	d.AppEnv = strings.ToLower(strings.TrimSpace(d.AppEnv))
	d.DatabaseURL = strings.TrimSpace(d.DatabaseURL)
	d.DatabaseDirectURL = strings.TrimSpace(d.DatabaseDirectURL)
	if d.AppEnv == "" {
		d.AppEnv = "development"
	}
	if d.DatabaseURL == "" {
		d.DatabaseURL = defaultDatabaseURL
	}

	switch d.AppEnv {
	case "development", "staging", "production":
	default:
		return fmt.Errorf("invalid APP_ENV %q: must be one of development, staging, production", d.AppEnv)
	}
	if isStrictEnv(d.AppEnv) && isLocalDatabase(d.DatabaseURL) {
		return fmt.Errorf("DATABASE_URL must not point to a local database in %s", d.AppEnv)
	}
	return nil
}

func isLocalDatabase(databaseURL string) bool {
	for _, host := range []string{"@localhost", "@127.0.0.1", "@postgres:"} {
		if strings.Contains(databaseURL, host) {
			return true
		}
	}
	return false
}

func isStrictEnv(appEnv string) bool {
	return appEnv == "staging" || appEnv == "production"
}

func normalizePort(raw string) (string, error) {
	port := strings.TrimSpace(raw)
	if port == "" {
		port = defaultPort
	}
	if n, err := strconv.Atoi(port); err != nil || n < 1 || n > 65535 {
		return "", fmt.Errorf("invalid PORT %q: must be a number between 1 and 65535", port)
	}
	return port, nil
}

func trimList(in []string) []string {
	out := make([]string, 0, len(in))
	for _, part := range in {
		if p := strings.TrimSpace(part); p != "" {
			out = append(out, p)
		}
	}
	return out
}
