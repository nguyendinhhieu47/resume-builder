package app

import (
	"context"
	"log/slog"
	"net"
	"net/url"
	"strings"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type AssistCommand struct {
	Spec     domain.AssistSpec
	Provider string
	APIKey   string
	Model    string
	BaseURL  string
}

type ProviderDefaults struct {
	OpenAIAPIKey  string
	GeminiAPIKey  string
	OllamaBaseURL string
}

type Service struct {
	gateway  domain.CompletionGateway
	defaults ProviderDefaults
	logger   *slog.Logger
}

func NewService(gateway domain.CompletionGateway, defaults ProviderDefaults) *Service {
	return &Service{
		gateway:  gateway,
		defaults: defaults,
		logger:   slog.Default(),
	}
}

func (s *Service) SetLogger(logger *slog.Logger) {
	if logger != nil {
		s.logger = logger
	}
}

func (s *Service) Assist(ctx context.Context, cmd AssistCommand) (domain.Suggestion, error) {
	provider := strings.ToLower(strings.TrimSpace(cmd.Provider))
	apiKey := strings.TrimSpace(cmd.APIKey)
	if apiKey == "" {
		switch provider {
		case "openai":
			apiKey = s.defaults.OpenAIAPIKey
		case "gemini":
			apiKey = s.defaults.GeminiAPIKey
		}
	}

	prompt := domain.BuildPrompt(cmd.Spec)

	switch provider {
	case "openai":
		if apiKey != "" {
			baseURL, err := resolveSafeBaseURL(cmd.BaseURL, "https://api.openai.com/v1", s.defaults.OllamaBaseURL)
			if err != nil {
				return domain.Suggestion{}, err
			}
			model := cmd.Model
			if strings.TrimSpace(model) == "" {
				model = "gpt-4o-mini"
			}
			if out, callErr := s.gateway.CompleteOpenAICompatible(ctx, baseURL, apiKey, model, prompt); callErr == nil && strings.TrimSpace(out) != "" {
				return domain.Suggestion{Result: strings.TrimSpace(out), Provider: "openai"}, nil
			}
		}

	case "ollama":
		// Ollama only runs against an administrator-configured OLLAMA_BASE_URL or a validated public HTTPS endpoint.
		defaultOllama := strings.TrimRight(s.defaults.OllamaBaseURL, "/")
		baseURL, err := resolveSafeBaseURL(cmd.BaseURL, defaultOllama, defaultOllama)
		if err == nil && baseURL != "" {
			model := cmd.Model
			if strings.TrimSpace(model) == "" {
				model = "llama3.2"
			}
			if out, callErr := s.gateway.CompleteOpenAICompatible(ctx, baseURL, apiKey, model, prompt); callErr == nil && strings.TrimSpace(out) != "" {
				return domain.Suggestion{Result: strings.TrimSpace(out), Provider: "ollama"}, nil
			}
		}

	case "gemini":
		if apiKey != "" {
			model := cmd.Model
			if strings.TrimSpace(model) == "" {
				model = "gemini-2.5-flash"
			}
			if out, callErr := s.gateway.CompleteGemini(ctx, apiKey, model, prompt); callErr == nil && strings.TrimSpace(out) != "" {
				return domain.Suggestion{Result: strings.TrimSpace(out), Provider: "gemini"}, nil
			}
		}
	}

	return domain.SynthesizeHeuristic(cmd.Spec), nil
}

// resolveSafeBaseURL prevents SSRF against internal Docker services, loopback, and cloud metadata IPs.
func resolveSafeBaseURL(clientURL, fallbackURL, trustedAdminURL string) (string, error) {
	raw := strings.TrimRight(strings.TrimSpace(clientURL), "/")
	if raw == "" {
		return strings.TrimRight(fallbackURL, "/"), nil
	}
	if trustedAdminURL != "" && raw == strings.TrimRight(trustedAdminURL, "/") {
		return raw, nil
	}

	parsed, err := url.Parse(raw)
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" {
		return "", errs.Validation("UNSAFE_BASE_URL", "Custom AI baseUrl must use https:// with a public hostname")
	}

	host := strings.ToLower(parsed.Hostname())
	if host == "localhost" || strings.HasSuffix(host, ".local") || strings.HasSuffix(host, ".internal") {
		return "", errs.Validation("UNSAFE_BASE_URL", "Private or local AI baseUrl is not allowed")
	}

	if ip := net.ParseIP(host); ip != nil {
		if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsUnspecified() {
			return "", errs.Validation("UNSAFE_BASE_URL", "Private IP addresses are not allowed in baseUrl")
		}
	}

	ips, lookupErr := net.LookupIP(host)
	if lookupErr == nil {
		for _, ip := range ips {
			if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() || ip.IsUnspecified() {
				return "", errs.Validation("UNSAFE_BASE_URL", "Resolved private IP address is not allowed in baseUrl")
			}
		}
	}

	return raw, nil
}
