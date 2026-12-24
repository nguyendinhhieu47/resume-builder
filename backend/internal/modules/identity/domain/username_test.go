package domain

import (
	"strings"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func TestValidateUsername(t *testing.T) {
	for _, name := range []string{"an1", "abc", "nguyen-an", "a-b-c", "123", strings.Repeat("a", 40), "guesting", "admin-an"} {
		if err := ValidateUsername(name); err != nil {
			t.Errorf("ValidateUsername(%q) = %v, want accepted", name, err)
		}
	}

	refused := map[string]string{
		"": "USERNAME_INVALID", "ab": "USERNAME_INVALID", strings.Repeat("a", 41): "USERNAME_INVALID",
		"-an": "USERNAME_INVALID", "an-": "USERNAME_INVALID", "a--n": "USERNAME_INVALID",
		"Nguyen": "USERNAME_INVALID", "an_b": "USERNAME_INVALID", "an b": "USERNAME_INVALID",
		" an1": "USERNAME_INVALID", "an1\n": "USERNAME_INVALID", "nguyễn": "USERNAME_INVALID",
		"guest-abc": "USERNAME_RESERVED",
	}
	for _, name := range []string{
		"account", "admin", "administrator", "api", "app", "auth", "billing", "blog", "contact", "dashboard",
		"docs", "documents", "ezcv", "guest", "help", "home", "info", "login", "logout", "mail", "moderator",
		"null", "official", "pricing", "privacy", "public", "register", "root", "security", "settings", "share",
		"staff", "status", "support", "system", "team", "terms", "undefined", "www",
	} {
		refused[name] = "USERNAME_RESERVED"
	}
	for name, code := range refused {
		err := ValidateUsername(name)
		e, ok := errs.As(err)
		if !ok || e.Code != code || e.Kind != errs.KindUnprocessable {
			t.Errorf("ValidateUsername(%q) = %v, want %s (422)", name, err, code)
		}
	}
}
