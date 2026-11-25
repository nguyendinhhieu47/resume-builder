package config

import (
	"fmt"
	"os"
	"strings"
)

const insecureDefaultJWTSecret = "dev-insecure-jwt-secret-change-in-production-32b"

type Config struct {
	AppEnv         string
	Port           string
	DatabaseURL    string
	JWTSecret      string
	FrontendOrigin string
	OpenAIAPIKey   string
	GeminiAPIKey   string
	OllamaBaseURL  string
}

func Load() (Config, error) {
	cfg := Config{
		AppEnv:         strings.ToLower(envOr("APP_ENV", "development")),
		Port:           envOr("PORT", "8080"),
		DatabaseURL:    envOr("DATABASE_URL", "postgres://kcv:kcv_secret@localhost:5432/kcv?sslmode=disable"),
		JWTSecret:      envOr("JWT_SECRET", insecureDefaultJWTSecret),
		FrontendOrigin: envOr("FRONTEND_ORIGIN", "http://localhost:3000"),
		OpenAIAPIKey:   strings.TrimSpace(os.Getenv("OPENAI_API_KEY")),
		GeminiAPIKey:   strings.TrimSpace(os.Getenv("GEMINI_API_KEY")),
		OllamaBaseURL:  strings.TrimSpace(os.Getenv("OLLAMA_BASE_URL")),
	}

	if cfg.AppEnv == "production" {
		if cfg.JWTSecret == "" || cfg.JWTSecret == insecureDefaultJWTSecret || len(cfg.JWTSecret) < 32 {
			return Config{}, fmt.Errorf("JWT_SECRET must be explicitly set to at least 32 characters in production")
		}
	}

	return cfg, nil
}

func envOr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}
