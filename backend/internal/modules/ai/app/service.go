package app

import (
	"context"
	"errors"
	"log/slog"
	"net"
	"net/url"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/netguard"
)

type AssistCommand struct {
	// UserID is whose credit the provider "ezcv" takes.
	UserID   uuid.UUID
	Spec     domain.AssistSpec
	Provider string
	APIKey   string
	Model    string
	BaseURL  string
}

type ProviderDefaults struct {
	EzCV          EzCVAI
	OllamaBaseURL string
}

type Service struct {
	gateway  domain.CompletionGateway
	credits  domain.CreditGuard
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

// WithCredits turns on the provider "ezcv", which never runs without a credit.
func (s *Service) WithCredits(credits domain.CreditGuard) *Service {
	s.credits = credits
	return s
}

func (s *Service) SetLogger(logger *slog.Logger) {
	if logger != nil {
		s.logger = logger
	}
}

func (s *Service) Assist(ctx context.Context, cmd AssistCommand) (domain.Suggestion, error) {
	prov, err := resolveProvider(ctx, s.defaults, cmd.Provider, cmd.APIKey, cmd.Model, cmd.BaseURL)
	if err != nil {
		return domain.Suggestion{}, err
	}
	if prov.Name == providerEzCV {
		return s.assistOnCredit(ctx, cmd, prov)
	}

	if prov.Enabled {
		req := domain.PromptRequest{
			BaseURL: prov.BaseURL, ClientSupplied: prov.ClientSupplied, APIKey: prov.APIKey, Model: prov.Model,
			Prompt: domain.BuildPrompt(cmd.Spec),
		}
		complete := s.gateway.CompleteOpenAICompatible
		if prov.Name == "gemini" {
			complete = s.gateway.CompleteGemini
		}
		out, _, callErr := complete(ctx, req)
		if callErr == nil && strings.TrimSpace(out) != "" {
			return domain.Suggestion{Result: strings.TrimSpace(out), Provider: prov.Name}, nil
		}
		if callErr == nil {
			callErr = errEmptyAnswer
		}
		s.logger.WarnContext(ctx, "ai assist fell back to templates",
			slog.String("provider", prov.Name),
			slog.String("model", prov.Model),
			slog.String("err", callErr.Error()),
		)
	}

	return domain.SynthesizeHeuristic(cmd.Spec), nil
}

// assistOnCredit answers with what EzCV AI wrote or with an error, never with a
// template.
func (s *Service) assistOnCredit(ctx context.Context, cmd AssistCommand, prov resolvedProvider) (domain.Suggestion, error) {
	spec := cmd.Spec
	messages := func() []domain.ChatMessage {
		return []domain.ChatMessage{
			{Role: "system", Content: domain.AssistSystemPrompt},
			{Role: "user", Content: domain.BuildPrompt(spec)},
		}
	}
	shortened, err := fitFirstCall(func() int { return domain.CallSize(prov.Model, messages(), nil) }, &spec.JobDescription)
	if err != nil {
		return domain.Suggestion{}, err
	}
	held, err := s.takeCredit(ctx, prov, cmd.UserID, domain.FeatureAssist)
	if err != nil {
		return domain.Suggestion{}, err
	}
	defer held.settle(ctx)

	callCtx, cancel := context.WithTimeout(ctx, assistTimeout)
	defer cancel()
	var out string
	var report domain.CallReport
	err = held.call(callCtx, messages(), nil, func(limits domain.CallLimits) (domain.TokenUsage, error) {
		var callErr error
		out, report, callErr = s.gateway.CompleteOpenAICompatible(callCtx, domain.PromptRequest{
			BaseURL: prov.BaseURL, APIKey: prov.APIKey, Model: prov.Model, Prompt: domain.BuildPrompt(spec), Limits: limits,
		})
		return report.Usage, callErr
	})
	out = strings.TrimSpace(out)
	switch {
	case err != nil:
	case report.FinishReason == domain.FinishLength:
		err = errAnswerCut
	case out == "":
		err = errEmptyAnswer
	}
	if err != nil {
		return domain.Suggestion{}, held.failed(ctx, domain.FeatureAssist, err)
	}
	held.deliver(ctx)
	return domain.Suggestion{Result: out, Provider: prov.Name, Credit: held.settle(ctx), Notices: notices(false, shortened)}, nil
}

const (
	baseURLLookupTimeout = 5 * time.Second
	assistTimeout        = 55 * time.Second
)

var (
	errEmptyAnswer = errors.New("the answer holds nothing usable")
	errAnswerCut   = errors.New("the answer was cut off at the output limit")
)

// resolveSafeBaseURL prevents SSRF against internal Docker services, loopback, and cloud metadata IPs.
func resolveSafeBaseURL(ctx context.Context, clientURL, fallbackURL, trustedAdminURL string) (string, error) {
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
		if netguard.IsBlockedIP(ip) {
			return "", errs.Validation("UNSAFE_BASE_URL", "Private IP addresses are not allowed in baseUrl")
		}
		return raw, nil
	}

	lookupCtx, cancel := context.WithTimeout(ctx, baseURLLookupTimeout)
	defer cancel()
	ips, lookupErr := net.DefaultResolver.LookupIPAddr(lookupCtx, host)
	if lookupErr != nil || len(ips) == 0 {
		return "", errs.Validation("UNSAFE_BASE_URL", "AI baseUrl host could not be resolved")
	}
	for _, addr := range ips {
		if netguard.IsBlockedIP(addr.IP) {
			return "", errs.Validation("UNSAFE_BASE_URL", "Resolved private IP address is not allowed in baseUrl")
		}
	}

	return raw, nil
}
