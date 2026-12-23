package app

import (
	"strings"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const (
	openAIDefaultBaseURL = "https://api.openai.com/v1"
	geminiDefaultBaseURL = "https://generativelanguage.googleapis.com/v1beta/openai"
	// geminiDefaultModel must be served to newly created API keys: Google answers
	// 404 for gemini-2.5-flash on keys made after its retirement.
	geminiDefaultModel = "gemini-3.5-flash-lite"
)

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
// A server-held API key is only ever paired with a fixed provider endpoint (or the admin Ollama URL);
// a client-chosen base URL is accepted only together with a client-supplied API key.
func resolveProvider(defaults ProviderDefaults, providerRaw, apiKeyRaw, modelRaw, baseURLRaw string) (resolvedProvider, error) {
	provider := strings.ToLower(strings.TrimSpace(providerRaw))
	if provider == "" {
		provider = "builtin"
	}
	apiKey := strings.TrimSpace(apiKeyRaw)
	model := strings.TrimSpace(modelRaw)
	clientURL := strings.TrimRight(strings.TrimSpace(baseURLRaw), "/")
	adminURL := strings.TrimRight(strings.TrimSpace(defaults.OllamaBaseURL), "/")

	switch provider {
	case "openai":
		return resolveKeyedProvider("openai", openAIDefaultBaseURL, "gpt-4o-mini", defaults.OpenAIAPIKey, adminURL, apiKey, model, clientURL)
	case "gemini":
		return resolveKeyedProvider("gemini", geminiDefaultBaseURL, geminiDefaultModel, defaults.GeminiAPIKey, adminURL, apiKey, model, clientURL)

	case "ollama":
		baseURL, err := resolveSafeBaseURL(clientURL, adminURL, adminURL)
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

func resolveKeyedProvider(name, defaultURL, defaultModel, serverKey, adminURL, clientKey, model, clientURL string) (resolvedProvider, error) {
	if model == "" {
		model = defaultModel
	}

	if clientKey != "" {
		baseURL, err := resolveSafeBaseURL(clientURL, defaultURL, adminURL)
		if err != nil {
			return resolvedProvider{}, err
		}
		return resolvedProvider{
			Name: name, BaseURL: baseURL, APIKey: clientKey, Model: model, Enabled: true,
			ClientSupplied: baseURL != defaultURL && baseURL != adminURL,
		}, nil
	}

	serverKey = strings.TrimSpace(serverKey)
	if serverKey == "" {
		return resolvedProvider{Name: "builtin"}, nil
	}
	if clientURL != "" && clientURL != defaultURL && (adminURL == "" || clientURL != adminURL) {
		return resolvedProvider{}, errs.Validation("BASE_URL_REQUIRES_API_KEY", "A custom baseUrl requires your own API key")
	}
	baseURL := defaultURL
	if clientURL != "" {
		baseURL = clientURL
	}
	return resolvedProvider{Name: name, BaseURL: baseURL, APIKey: serverKey, Model: model, Enabled: true}, nil
}
