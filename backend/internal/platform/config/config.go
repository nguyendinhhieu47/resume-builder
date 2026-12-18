package config

import (
	"fmt"
	"strconv"
	"strings"

	"github.com/caarlos0/env/v11"
)

//nolint:gosec // dev-only placeholder; production startup validation rejects it
const insecureDefaultJWTSecret = "dev-insecure-jwt-secret-change-in-production-32b"

type Config struct {
	AppEnv               string   `env:"APP_ENV" envDefault:"development"`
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
	CronSecret           string   `env:"CRON_SECRET"`
	OpenAIAPIKey         string   `env:"OPENAI_API_KEY"`
	GeminiAPIKey         string   `env:"GEMINI_API_KEY"`
	OllamaBaseURL        string   `env:"OLLAMA_BASE_URL"`
}

// Load reads the configuration from the environment. Malformed numbers and
// booleans are errors rather than silent fallbacks.
func Load() (Config, error) {
	var cfg Config
	if err := env.Parse(&cfg); err != nil {
		return Config{}, fmt.Errorf("parse environment: %w", err)
	}

	cfg.AppEnv = strings.ToLower(strings.TrimSpace(cfg.AppEnv))
	cfg.DBQueryExecMode = strings.ToLower(strings.TrimSpace(cfg.DBQueryExecMode))
	cfg.Port = strings.TrimSpace(cfg.Port)
	cfg.DatabaseURL = strings.TrimSpace(cfg.DatabaseURL)
	cfg.DatabaseDirectURL = strings.TrimSpace(cfg.DatabaseDirectURL)
	cfg.FrontendOrigin = strings.TrimSpace(cfg.FrontendOrigin)
	cfg.FrontendInternalURL = strings.TrimSpace(cfg.FrontendInternalURL)
	cfg.InternalRenderSecret = strings.TrimSpace(cfg.InternalRenderSecret)
	cfg.CronSecret = strings.TrimSpace(cfg.CronSecret)
	cfg.OpenAIAPIKey = strings.TrimSpace(cfg.OpenAIAPIKey)
	cfg.GeminiAPIKey = strings.TrimSpace(cfg.GeminiAPIKey)
	cfg.OllamaBaseURL = strings.TrimSpace(cfg.OllamaBaseURL)

	// Variables that are set but blank (compose passes "${VAR:-}") fall back to
	// their defaults, as they always have.
	if cfg.Port == "" {
		cfg.Port = "8080"
	}
	if n, err := strconv.Atoi(cfg.Port); err != nil || n < 1 || n > 65535 {
		return Config{}, fmt.Errorf("invalid PORT %q: must be a number between 1 and 65535", cfg.Port)
	}
	if cfg.DatabaseURL == "" {
		cfg.DatabaseURL = "postgres://ezcv:ezcv_secret@localhost:5432/ezcv?sslmode=disable"
	}
	if cfg.JWTSecret = strings.TrimSpace(cfg.JWTSecret); cfg.JWTSecret == "" {
		cfg.JWTSecret = insecureDefaultJWTSecret
	}
	if cfg.AppEnv == "" {
		cfg.AppEnv = "development"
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

	switch cfg.AppEnv {
	case "development", "staging", "production":
	default:
		return Config{}, fmt.Errorf("invalid APP_ENV %q: must be one of development, staging, production", cfg.AppEnv)
	}

	if cfg.AppEnv == "staging" || cfg.AppEnv == "production" {
		if cfg.JWTSecret == "" || cfg.JWTSecret == insecureDefaultJWTSecret || len(cfg.JWTSecret) < 32 {
			return Config{}, fmt.Errorf("JWT_SECRET must be explicitly set to at least 32 characters in %s", cfg.AppEnv)
		}
		if strings.Contains(cfg.DatabaseURL, "@localhost") || strings.Contains(cfg.DatabaseURL, "@postgres:") {
			return Config{}, fmt.Errorf("DATABASE_URL must not point to a local database in %s", cfg.AppEnv)
		}
		if len(cfg.CronSecret) < 16 {
			return Config{}, fmt.Errorf("CRON_SECRET must be set to at least 16 characters in %s", cfg.AppEnv)
		}
	}

	return cfg, nil
}

// MigrationDatabaseURL is the connection string migrations run on:
// DATABASE_DIRECT_URL when set (a session-capable connection that can hold the
// migration advisory lock), else DATABASE_URL.
func (c Config) MigrationDatabaseURL() string {
	if c.DatabaseDirectURL != "" {
		return c.DatabaseDirectURL
	}
	return c.DatabaseURL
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
