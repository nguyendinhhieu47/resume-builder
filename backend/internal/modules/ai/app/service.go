package app

import (
	"context"
	"log/slog"
	"net"
	"net/url"
	"strings"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/safehttp"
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
	prov, err := resolveProvider(s.defaults, cmd.Provider, cmd.APIKey, cmd.Model, cmd.BaseURL)
	if err != nil {
		return domain.Suggestion{}, err
	}

	prompt := domain.BuildPrompt(cmd.Spec)

	if prov.Enabled {
		var out string
		var callErr error
		if prov.Name == "gemini" {
			out, callErr = s.gateway.CompleteGemini(ctx, prov.APIKey, prov.Model, prompt)
		} else {
			out, callErr = s.gateway.CompleteOpenAICompatible(ctx, prov.BaseURL, prov.APIKey, prov.Model, prompt, prov.ClientSupplied)
		}
		if callErr == nil && strings.TrimSpace(out) != "" {
			return domain.Suggestion{Result: strings.TrimSpace(out), Provider: prov.Name}, nil
		}
	}

	return domain.SynthesizeHeuristic(cmd.Spec), nil
}

const baseURLLookupTimeout = 5 * time.Second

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
		if safehttp.IsBlockedIP(ip) {
			return "", errs.Validation("UNSAFE_BASE_URL", "Private IP addresses are not allowed in baseUrl")
		}
		return raw, nil
	}

	lookupCtx, cancel := context.WithTimeout(context.Background(), baseURLLookupTimeout)
	defer cancel()
	ips, lookupErr := net.DefaultResolver.LookupIPAddr(lookupCtx, host)
	if lookupErr != nil || len(ips) == 0 {
		return "", errs.Validation("UNSAFE_BASE_URL", "AI baseUrl host could not be resolved")
	}
	for _, addr := range ips {
		if safehttp.IsBlockedIP(addr.IP) {
			return "", errs.Validation("UNSAFE_BASE_URL", "Resolved private IP address is not allowed in baseUrl")
		}
	}

	return raw, nil
}
