package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
)

const insecureDefaultJWTSecret = "dev-insecure-jwt-secret-change-in-production-32b"

type Config struct {
	AppEnv               string
	Port                 string
	DatabaseURL          string
	DatabaseDirectURL    string
	AutoMigrate          bool
	DBMaxConns           int32
	DBMinConns           int32
	DBQueryExecMode      string
	JWTSecret            string
	FrontendOrigin       string
	AllowedOrigins       []string
	TrustProxyHeaders    bool
	FrontendInternalURL  string
	InternalRenderSecret string
	OpenAIAPIKey         string
	GeminiAPIKey         string
	OllamaBaseURL        string
}

func Load() (Config, error) {
	frontendOrigin := envOr("FRONTEND_ORIGIN", "http://localhost:3000")
	cfg := Config{
		AppEnv:               strings.ToLower(envOr("APP_ENV", "development")),
		Port:                 envOr("PORT", "8080"),
		DatabaseURL:          envOr("DATABASE_URL", "postgres://ezcv:ezcv_secret@localhost:5432/ezcv?sslmode=disable"),
		DatabaseDirectURL:    strings.TrimSpace(os.Getenv("DATABASE_DIRECT_URL")),
		AutoMigrate:          envBoolOr("AUTO_MIGRATE", false),
		DBMaxConns:           envInt32Or("DB_MAX_CONNS", 10),
		DBMinConns:           envInt32Or("DB_MIN_CONNS", 1),
		DBQueryExecMode:      strings.ToLower(envOr("DB_QUERY_EXEC_MODE", "auto")),
		JWTSecret:            envOr("JWT_SECRET", insecureDefaultJWTSecret),
		FrontendOrigin:       frontendOrigin,
		AllowedOrigins:       splitList(envOr("ALLOWED_ORIGINS", frontendOrigin)),
		TrustProxyHeaders:    envBoolOr("TRUST_PROXY_HEADERS", false),
		FrontendInternalURL:  envOr("FRONTEND_INTERNAL_URL", frontendOrigin),
		InternalRenderSecret: strings.TrimSpace(os.Getenv("INTERNAL_RENDER_SECRET")),
		OpenAIAPIKey:         strings.TrimSpace(os.Getenv("OPENAI_API_KEY")),
		GeminiAPIKey:         strings.TrimSpace(os.Getenv("GEMINI_API_KEY")),
		OllamaBaseURL:        strings.TrimSpace(os.Getenv("OLLAMA_BASE_URL")),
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

func envOr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func splitList(raw string) []string {
	out := make([]string, 0)
	for _, part := range strings.Split(raw, ",") {
		if p := strings.TrimSpace(part); p != "" {
			out = append(out, p)
		}
	}
	return out
}

func envBoolOr(key string, fallback bool) bool {
	v := strings.TrimSpace(strings.ToLower(os.Getenv(key)))
	switch v {
	case "true", "1", "yes", "on":
		return true
	case "false", "0", "no", "off":
		return false
	default:
		return fallback
	}
}

func envInt32Or(key string, fallback int32) int32 {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	n, err := strconv.ParseInt(v, 10, 32)
	if err != nil {
		return fallback
	}
	return int32(n)
}
