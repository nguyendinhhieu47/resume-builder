package app

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type noopGateway struct{}

func (noopGateway) CompleteOpenAICompatible(context.Context, string, string, string, string, bool) (string, error) {
	return "mocked completion", nil
}
func (noopGateway) CompleteGemini(context.Context, string, string, string) (string, error) {
	return "mocked gemini", nil
}
func (noopGateway) CompleteWithTools(context.Context, domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
	return domain.ToolCompletionResponse{Content: "mocked tool completion"}, nil
}
func (noopGateway) CompleteStructuredJSON(context.Context, domain.StructuredJSONRequest) (json.RawMessage, error) {
	return json.RawMessage(`{"aiScore":85,"summary":"Solid CV","strengths":["Clear metrics"],"issues":[]}`), nil
}

func TestSSRFGuardBlocksPrivateAndInternalBaseURLs(t *testing.T) {
	svc := NewService(noopGateway{}, ProviderDefaults{OpenAIAPIKey: "sk-test"})

	unsafeURLs := []string{
		"http://postgres:5432",
		"https://localhost:8080/v1",
		"https://127.0.0.1/v1",
		"https://169.254.169.254/latest/meta-data",
		"https://10.0.0.5/v1",
	}

	for _, bad := range unsafeURLs {
		_, err := svc.Assist(context.Background(), AssistCommand{
			Provider: "openai",
			BaseURL:  bad,
			Spec:     domain.AssistSpec{Action: "improve_bullet", Text: "wrote APIs"},
		})
		if !errs.IsKind(err, errs.KindValidation) {
			t.Fatalf("expected SSRF validation error for %q, got %v", bad, err)
		}
	}
}

func TestBuiltinHeuristicFallbackWorksWithoutKeys(t *testing.T) {
	svc := NewService(noopGateway{}, ProviderDefaults{})
	res, err := svc.Assist(context.Background(), AssistCommand{
		Provider: "builtin",
		Spec: domain.AssistSpec{
			Action:         "improve_bullet",
			Text:           "optimized SQL queries",
			JobDescription: "Senior Golang & PostgreSQL Engineer",
		},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Provider != "builtin-ats-xyz" || len(res.Variants) != 3 || !strings.Contains(res.Variants[1], "Golang") {
		t.Fatalf("unexpected heuristic result: %+v", res)
	}
}
