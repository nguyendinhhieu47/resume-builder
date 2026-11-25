package config

import "testing"

func TestLoadRejectsInsecureJWTSecretInProduction(t *testing.T) {
	t.Setenv("APP_ENV", "production")
	t.Setenv("JWT_SECRET", "")

	if _, err := Load(); err == nil {
		t.Fatal("expected error when JWT_SECRET is default/empty in production, got nil")
	}

	t.Setenv("JWT_SECRET", "too-short")
	if _, err := Load(); err == nil {
		t.Fatal("expected error when JWT_SECRET is shorter than 32 chars in production, got nil")
	}

	t.Setenv("JWT_SECRET", "0123456789abcdef0123456789abcdef-strong-secret")
	cfg, err := Load()
	if err != nil {
		t.Fatalf("expected valid production config, got error: %v", err)
	}
	if cfg.AppEnv != "production" {
		t.Fatalf("expected AppEnv=production, got %s", cfg.AppEnv)
	}
}
