package app

import (
	"context"
	"fmt"
	"strings"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const (
	openAIDefaultBaseURL = "https://api.openai.com/v1"
	geminiDefaultBaseURL = "https://generativelanguage.googleapis.com/v1beta/openai"
	// geminiDefaultModel must be served to newly created API keys: Google answers
	// 404 for gemini-2.5-flash on keys made after its retirement.
	geminiDefaultModel = "gemini-3.5-flash-lite"
	openAIDefaultModel = "gpt-4o-mini"

	providerEzCV = "ezcv"
)

// openAIDefaultPrice is what openAIDefaultModel costs.
var openAIDefaultPrice = domain.Price{Input: 150_000, Output: 600_000}

// EzCVAI is what the provider "ezcv" runs on: the owner's key, and the only
// model it is used with. The zero value is a server without EzCV AI.
type EzCVAI struct {
	Model string
	Price domain.Price

	baseURL, apiKey string
	effort          string
}

func (e EzCVAI) Configured() bool { return e.apiKey != "" }

// NewEzCVAI picks Gemini with the given model and price, or OpenAI with its own
// when only that key is set. A price at which not even the first call of a
// request is sure to stay within its limit is an error, and leaves EzCV AI off.
func NewEzCVAI(geminiKey, openAIKey, geminiModel string, geminiPrice domain.Price) (EzCVAI, error) {
	var e EzCVAI
	switch {
	case geminiKey != "":
		e = EzCVAI{Model: geminiModel, Price: geminiPrice, baseURL: geminiDefaultBaseURL, apiKey: geminiKey, effort: reasoningEffort(geminiModel)}
	case openAIKey != "":
		e = EzCVAI{Model: openAIDefaultModel, Price: openAIDefaultPrice, baseURL: openAIDefaultBaseURL, apiKey: openAIKey}
	default:
		return EzCVAI{}, nil
	}
	if worst := e.Price.WorstCase(domain.MaxFirstCallBytes); worst > domain.MaxRequestMicros {
		return EzCVAI{}, fmt.Errorf("one call to %s may cost %d micro-USD, more than the %d a request may cost", e.Model, worst, domain.MaxRequestMicros)
	}
	return e, nil
}

// reasoningEffort is the least thinking a Gemini model accepts. Thinking counts
// against the output limit and cannot be switched off since Gemini 3; a model
// that does not know "minimal" refuses the call.
func reasoningEffort(model string) string {
	for _, prefix := range []string{"gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash", "gemini-3-flash"} {
		if strings.HasPrefix(model, prefix) {
			return "minimal"
		}
	}
	return "low"
}

type resolvedProvider struct {
	Name    string
	BaseURL string
	APIKey  string
	Model   string
	Enabled bool
	// ClientSupplied is true when BaseURL came from the client (not a provider default or the admin Ollama URL).
	ClientSupplied bool
}

// resolveProvider is the single place deciding the endpoint and key for Assist, Chat and Review.
// The owner's key goes only with the provider "ezcv", to its fixed endpoint and with its fixed
// model; whatever the client sends along is ignored then. Everything else needs the client's own key.
func resolveProvider(ctx context.Context, defaults ProviderDefaults, providerRaw, apiKeyRaw, modelRaw, baseURLRaw string) (resolvedProvider, error) {
	apiKey := strings.TrimSpace(apiKeyRaw)
	model := strings.TrimSpace(modelRaw)
	clientURL := strings.TrimRight(strings.TrimSpace(baseURLRaw), "/")
	adminURL := strings.TrimRight(strings.TrimSpace(defaults.OllamaBaseURL), "/")

	switch strings.ToLower(strings.TrimSpace(providerRaw)) {
	case providerEzCV:
		e := defaults.EzCV
		if !e.Configured() {
			return resolvedProvider{}, errNotConfigured()
		}
		return resolvedProvider{Name: providerEzCV, BaseURL: e.baseURL, APIKey: e.apiKey, Model: e.Model, Enabled: true}, nil

	case "openai":
		return resolveKeyedProvider(ctx, "openai", openAIDefaultBaseURL, openAIDefaultModel, adminURL, apiKey, model, clientURL)
	case "gemini":
		return resolveKeyedProvider(ctx, "gemini", geminiDefaultBaseURL, geminiDefaultModel, adminURL, apiKey, model, clientURL)

	case "ollama":
		baseURL, err := resolveSafeBaseURL(ctx, clientURL, adminURL, adminURL)
		if err != nil {
			return resolvedProvider{}, err
		}
		if baseURL == "" {
			return resolvedProvider{Name: "builtin"}, nil
		}
		if model == "" {
			model = "llama3.2"
		}
		return resolvedProvider{
			Name: "ollama", BaseURL: baseURL, APIKey: apiKey, Model: model, Enabled: true,
			ClientSupplied: baseURL != adminURL,
		}, nil

	default:
		return resolvedProvider{Name: "builtin"}, nil
	}
}

func resolveKeyedProvider(ctx context.Context, name, defaultURL, defaultModel, adminURL, apiKey, model, clientURL string) (resolvedProvider, error) {
	if apiKey == "" {
		return resolvedProvider{}, errs.Unprocessable(domain.CodeAPIKeyRequired, "This provider needs your own API key")
	}
	if model == "" {
		model = defaultModel
	}
	baseURL, err := resolveSafeBaseURL(ctx, clientURL, defaultURL, adminURL)
	if err != nil {
		return resolvedProvider{}, err
	}
	return resolvedProvider{
		Name: name, BaseURL: baseURL, APIKey: apiKey, Model: model, Enabled: true,
		ClientSupplied: baseURL != defaultURL && baseURL != adminURL,
	}, nil
}

func errNotConfigured() error {
	return errs.Unavailable(domain.CodeNotConfigured, "EzCV AI is not available on this server")
}
