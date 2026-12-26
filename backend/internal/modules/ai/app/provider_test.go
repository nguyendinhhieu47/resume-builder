package app

import (
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

var geminiPrice = domain.Price{Input: 300_000, Output: 2_500_000}

// ownerDefaults is a server on which everything is set up.
func ownerDefaults(t *testing.T) ProviderDefaults {
	t.Helper()
	ezcv, err := NewEzCVAI("owner-gemini", "owner-openai", "gemini-3.5-flash-lite", geminiPrice)
	if err != nil {
		t.Fatal(err)
	}
	return ProviderDefaults{EzCV: ezcv, OllamaBaseURL: "http://ollama:11434/v1"}
}

func requireCode(t *testing.T, err error, kind errs.Kind, code string) *errs.Error {
	t.Helper()
	e, ok := errs.As(err)
	if !ok || e.Kind != kind || e.Code != code {
		t.Fatalf("error = %v, want %s", err, code)
	}
	return e
}

func TestResolveProvider_OwnKeyIsRequired(t *testing.T) {
	for _, defaults := range []ProviderDefaults{{}, ownerDefaults(t)} {
		for _, provider := range []string{"openai", "gemini", " OpenAI "} {
			for _, model := range []string{"", "gemini-3.5-flash-lite", "gpt-4o-mini"} {
				for _, baseURL := range []string{"", "https://api.openai.com/v1", geminiDefaultBaseURL, "http://ollama:11434/v1", "https://attacker.example", "http://127.0.0.1"} {
					got, err := resolveProvider(t.Context(), defaults, provider, " ", model, baseURL)
					_ = requireCode(t, err, errs.KindUnprocessable, "API_KEY_REQUIRED")
					if got != (resolvedProvider{}) {
						t.Fatalf("resolved %+v next to the error", got)
					}
				}
			}
		}
	}
}

func TestResolveProvider_OwnKey(t *testing.T) {
	for _, tc := range []struct{ provider, model, baseURL, wantModel, wantURL string }{
		{"openai", "", "", "gpt-4o-mini", "https://api.openai.com/v1"},
		// gemini-2.5-flash answers 404 "no longer available to new users".
		{"gemini", "", "", "gemini-3.5-flash-lite", geminiDefaultBaseURL},
		{"openai", "mine", "https://8.8.8.8/v1", "mine", "https://8.8.8.8/v1"},
	} {
		got, err := resolveProvider(t.Context(), ownerDefaults(t), tc.provider, "user-key", tc.model, tc.baseURL)
		want := resolvedProvider{
			Name: tc.provider, BaseURL: tc.wantURL, APIKey: "user-key", Model: tc.wantModel, Enabled: true, ClientSupplied: tc.baseURL != "",
		}
		if err != nil || got != want {
			t.Errorf("%+v resolved to %+v, %v", tc, got, err)
		}
	}
}

func TestResolveProvider_EzCVIgnoresTheClient(t *testing.T) {
	const openAI = "https://api.openai.com/v1"
	for _, tc := range []struct{ gemini, openai, key, model, url, effort string }{
		{"owner-gemini", "owner-openai", "owner-gemini", "gemini-3.5-flash-lite", geminiDefaultBaseURL, "minimal"},
		{"owner-gemini", "", "owner-gemini", "gemini-3.5-flash-lite", geminiDefaultBaseURL, "minimal"},
		{"", "owner-openai", "owner-openai", "gpt-4o-mini", openAI, ""},
	} {
		ezcv, err := NewEzCVAI(tc.gemini, tc.openai, "gemini-3.5-flash-lite", geminiPrice)
		if err != nil {
			t.Fatal(err)
		}
		got, err := resolveProvider(t.Context(), ProviderDefaults{EzCV: ezcv}, "ezcv", "client-key", "gpt-5-pro", "https://attacker.example")
		want := resolvedProvider{Name: "ezcv", BaseURL: tc.url, APIKey: tc.key, Model: tc.model, Enabled: true}
		if err != nil || got != want || ezcv.effort != tc.effort || !ezcv.Configured() {
			t.Errorf("%+v resolved to %+v, %+v, %v", tc, got, ezcv, err)
		}
	}
	_, err := resolveProvider(t.Context(), ProviderDefaults{}, "ezcv", "client-key", "m", "https://8.8.8.8/v1")
	_ = requireCode(t, err, errs.KindUnavailable, "AI_NOT_CONFIGURED")
}

func TestNewEzCVAI_Price(t *testing.T) {
	ezcv, err := NewEzCVAI("", "k", "gemini-3.5-flash-lite", geminiPrice)
	if err != nil || ezcv.Price != (domain.Price{Input: 150_000, Output: 600_000}) {
		t.Fatalf("OpenAI = %+v, %v", ezcv, err)
	}
	if ezcv, err := NewEzCVAI("", "", "m", geminiPrice); err != nil || ezcv.Configured() {
		t.Fatalf("no key = %+v, %v", ezcv, err)
	}
	// 24,000 tokens in and 4,096 out have to fit in 20,000 micro-USD.
	if ezcv, err := NewEzCVAI("k", "", "m", domain.Price{Input: 300_000, Output: 3_200_000}); err == nil || ezcv.Configured() {
		t.Fatalf("a model too expensive for one request = %+v, %v", ezcv, err)
	}
}

func TestReasoningEffort_SupportedByTheModel(t *testing.T) {
	for model, want := range map[string]string{
		"gemini-3.5-flash-lite": "minimal", "gemini-3.1-flash-lite": "minimal", "gemini-3.6-flash": "minimal", "gemini-3-flash-preview": "minimal",
		// These refuse "minimal".
		"gemini-3.8-flash": "low", "gemini-3.1-pro-preview": "low", "gemini-2.5-flash-lite": "low",
	} {
		if got := reasoningEffort(model); got != want {
			t.Errorf("%s: %q, want %q", model, got, want)
		}
	}
}

func TestResolveProvider_Ollama(t *testing.T) {
	for _, baseURL := range []string{"", "http://ollama:11434/v1"} {
		got, err := resolveProvider(t.Context(), ownerDefaults(t), "ollama", "", "", baseURL)
		want := resolvedProvider{Name: "ollama", BaseURL: "http://ollama:11434/v1", Model: "llama3.2", Enabled: true}
		if err != nil || got != want {
			t.Fatalf("unexpected resolution: %+v, %v", got, err)
		}
	}
}

func TestResolveProvider_BuiltinByDefault(t *testing.T) {
	for _, provider := range []string{"", "builtin", "unknown"} {
		got, err := resolveProvider(t.Context(), ownerDefaults(t), provider, "k", "m", "https://8.8.8.8/v1")
		if err != nil || got != (resolvedProvider{Name: "builtin"}) {
			t.Fatalf("%q = %+v, %v", provider, got, err)
		}
	}
}

func TestResolveSafeBaseURL_RejectsUnresolvableHost(t *testing.T) {
	_, err := resolveSafeBaseURL(t.Context(), "https://does-not-exist.invalid", "", "")
	_ = requireCode(t, err, errs.KindValidation, "UNSAFE_BASE_URL")
}
