package app

import (
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func requireValidationCode(t *testing.T, err error, code string) {
	t.Helper()
	e, ok := errs.As(err)
	if !ok || e.Kind != errs.KindValidation || e.Code != code {
		t.Fatalf("expected validation error %q, got %v", code, err)
	}
}

func TestResolveProvider_ServerKeyRejectsCustomBaseURL(t *testing.T) {
	d := ProviderDefaults{OpenAIAPIKey: "srv-key"}
	_, err := resolveProvider(d, "openai", "", "", "https://attacker.example")
	requireValidationCode(t, err, "BASE_URL_REQUIRES_API_KEY")
}

func TestResolveProvider_ServerKeyUsesFixedEndpoint(t *testing.T) {
	d := ProviderDefaults{OpenAIAPIKey: "srv-key"}
	got, err := resolveProvider(d, "openai", "", "", "")
	if err != nil {
		t.Fatal(err)
	}
	if got.BaseURL != "https://api.openai.com/v1" || got.APIKey != "srv-key" || got.ClientSupplied {
		t.Fatalf("unexpected resolution: %+v", got)
	}
}

func TestResolveProvider_ClientKeyMayUseCustomBaseURL(t *testing.T) {
	got, err := resolveProvider(ProviderDefaults{OpenAIAPIKey: "srv-key"}, "openai", "user-key", "", "https://8.8.8.8/v1")
	if err != nil {
		t.Fatal(err)
	}
	if got.BaseURL != "https://8.8.8.8/v1" || got.APIKey != "user-key" || !got.ClientSupplied {
		t.Fatalf("unexpected resolution: %+v", got)
	}
}

func TestResolveProvider_GeminiServerKeyFixedEndpoint(t *testing.T) {
	d := ProviderDefaults{GeminiAPIKey: "srv-gem"}
	_, err := resolveProvider(d, "gemini", "", "", "https://attacker.example")
	requireValidationCode(t, err, "BASE_URL_REQUIRES_API_KEY")
}

func TestResolveProvider_OllamaAdminURLAllowed(t *testing.T) {
	d := ProviderDefaults{OllamaBaseURL: "http://ollama:11434/v1"}
	got, err := resolveProvider(d, "ollama", "", "", "http://ollama:11434/v1")
	if err != nil {
		t.Fatal(err)
	}
	if got.Name != "ollama" || got.BaseURL != "http://ollama:11434/v1" || got.ClientSupplied {
		t.Fatalf("unexpected resolution: %+v", got)
	}
}

func TestResolveProvider_NoKeyFallsBackToBuiltin(t *testing.T) {
	got, err := resolveProvider(ProviderDefaults{}, "openai", "", "", "")
	if err != nil {
		t.Fatal(err)
	}
	if got.Name != "builtin" || got.Enabled {
		t.Fatalf("unexpected resolution: %+v", got)
	}
}

func TestResolveSafeBaseURL_RejectsUnresolvableHost(t *testing.T) {
	_, err := resolveSafeBaseURL("https://does-not-exist.invalid", "", "")
	requireValidationCode(t, err, "UNSAFE_BASE_URL")
}

func TestResolveProvider_GeminiDefaultModelIsAvailableToNewKeys(t *testing.T) {
	got, err := resolveProvider(ProviderDefaults{GeminiAPIKey: "srv-gem"}, "gemini", "", "", "")
	if err != nil {
		t.Fatal(err)
	}
	// gemini-2.5-flash answers 404 "no longer available to new users".
	if got.Model != "gemini-3.5-flash-lite" {
		t.Fatalf("default gemini model = %q, want gemini-3.5-flash-lite", got.Model)
	}
}
