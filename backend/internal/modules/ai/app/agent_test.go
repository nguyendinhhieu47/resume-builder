package app

import (
	"context"
	"encoding/json"
	"errors"
	"regexp"
	"strings"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type scriptedGateway struct {
	toolStepFn   func(step int, req domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error)
	structuredFn func(req domain.StructuredJSONRequest) (json.RawMessage, error)
	promptFn     func(req domain.PromptRequest) (string, domain.CallReport, error)
	// report comes with structuredFn's answers.
	report domain.CallReport
	calls  int
}

func (g *scriptedGateway) CompleteOpenAICompatible(_ context.Context, req domain.PromptRequest) (string, domain.CallReport, error) {
	if g.promptFn != nil {
		return g.promptFn(req)
	}
	return "", domain.CallReport{}, nil
}
func (g *scriptedGateway) CompleteGemini(context.Context, domain.PromptRequest) (string, domain.CallReport, error) {
	return "", domain.CallReport{}, nil
}
func (g *scriptedGateway) CompleteWithTools(_ context.Context, req domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
	g.calls++
	if g.toolStepFn != nil {
		return g.toolStepFn(g.calls, req)
	}
	return domain.ToolCompletionResponse{Content: "done"}, nil
}
func (g *scriptedGateway) CompleteStructuredJSON(_ context.Context, req domain.StructuredJSONRequest) (json.RawMessage, domain.CallReport, error) {
	if g.structuredFn != nil {
		raw, err := g.structuredFn(req)
		return raw, g.report, err
	}
	return json.RawMessage(`{}`), domain.CallReport{}, nil
}

func sampleResumeJSON() json.RawMessage {
	return json.RawMessage(`{
		"personalInfo": {
			"fullName": "Alex Nguyen",
			"title": "Backend Engineer",
			"email": "alex@example.com",
			"summary": "Backend engineer building APIs."
		},
		"experience": [
			{
				"id": "11111111-1111-4111-8111-111111111111",
				"company": "Acme",
				"position": "Software Engineer",
				"startDate": "2022-01",
				"endDate": "Present",
				"highlights": ["Built REST APIs in Go"]
			}
		],
		"education": [],
		"skills": [{"name": "Backend", "keywords": ["Go", "PostgreSQL"]}],
		"projects": []
	}`)
}

func TestAgentChatReActLoopProposesValidatedPatch(t *testing.T) {
	gw := &scriptedGateway{
		toolStepFn: func(step int, req domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
			switch step {
			case 1:
				return domain.ToolCompletionResponse{
					ToolCalls: []domain.ToolCall{
						{ID: "tc1", Name: "analyze_ats", Arguments: json.RawMessage(`{}`)},
					},
				}, nil
			case 2:
				return domain.ToolCompletionResponse{
					ToolCalls: []domain.ToolCall{
						{
							ID:   "tc2",
							Name: "patch_cv_content",
							Arguments: json.RawMessage(`{
								"summary": "Strengthen summary with Go and PostgreSQL metrics",
								"patch": {
									"personalInfo": {
										"summary": "Backend Engineer with 4+ years scaling Go and PostgreSQL microservices to 99.95% availability."
									}
								}
							}`),
						},
					},
				}, nil
			default:
				return domain.ToolCompletionResponse{
					Content: "Updated your summary to highlight Go and PostgreSQL impact.",
				}, nil
			}
		},
	}

	svc := NewService(gw, ProviderDefaults{})
	var events []domain.ChatEvent
	res, err := svc.Chat(context.Background(), ChatCommand{
		Locale:   "en",
		Provider: "openai",
		APIKey:   "sk-test",
		Content:  sampleResumeJSON(),
		TargetJD: "Looking for Senior Go and PostgreSQL Engineer",
		Messages: []domain.ChatMessage{{Role: "user", Content: "Tailor my summary"}},
	}, func(ev domain.ChatEvent) error {
		events = append(events, ev)
		return nil
	})

	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if res.Steps != 3 || len(res.Proposals) != 1 {
		t.Fatalf("expected 3 steps and 1 proposal, got steps=%d proposals=%d", res.Steps, len(res.Proposals))
	}
	if res.Proposals[0].Kind != "patch_content" || res.Proposals[0].Section != "personalInfo" {
		t.Fatalf("unexpected proposal metadata: %+v", res.Proposals[0])
	}
	hasProposalEvent := false
	hasDoneEvent := false
	for _, ev := range events {
		if ev.Type == "proposal" {
			hasProposalEvent = true
		}
		if ev.Type == "done" {
			hasDoneEvent = true
		}
	}
	if !hasProposalEvent || !hasDoneEvent {
		t.Fatalf("expected proposal and done SSE events, got %+v", events)
	}
}

func TestAgentChatSelfCorrectsInvalidSchemaPatch(t *testing.T) {
	gw := &scriptedGateway{
		toolStepFn: func(step int, req domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
			switch step {
			case 1:
				return domain.ToolCompletionResponse{
					ToolCalls: []domain.ToolCall{
						{
							ID:        "tc1",
							Name:      "patch_cv_content",
							Arguments: json.RawMessage(`{"summary":"bad email","patch":{"personalInfo":{"email":"not-an-email"}}}`),
						},
					},
				}, nil
			case 2:
				lastToolMsg := req.Messages[len(req.Messages)-1].Content
				if !strings.Contains(lastToolMsg, "INVALID_CONTENT_SCHEMA") {
					t.Fatalf("expected schema error feedback in tool message, got %s", lastToolMsg)
				}
				return domain.ToolCompletionResponse{
					ToolCalls: []domain.ToolCall{
						{
							ID:        "tc2",
							Name:      "patch_cv_content",
							Arguments: json.RawMessage(`{"summary":"fix email","patch":{"personalInfo":{"email":"alex.ng@example.com"}}}`),
						},
					},
				}, nil
			default:
				return domain.ToolCompletionResponse{Content: "Fixed email format."}, nil
			}
		},
	}

	svc := NewService(gw, ProviderDefaults{})
	res, err := svc.Chat(context.Background(), ChatCommand{
		Locale:   "en",
		Provider: "gemini",
		APIKey:   "gem-test",
		Content:  sampleResumeJSON(),
		Messages: []domain.ChatMessage{{Role: "user", Content: "Update email"}},
	}, nil)
	if err != nil {
		t.Fatalf("unexpected err: %v", err)
	}
	if len(res.Proposals) != 1 || res.Proposals[0].Summary != "fix email" {
		t.Fatalf("expected 1 valid proposal after self-correction, got %+v", res.Proposals)
	}
}

func TestAgentChatDuplicateGuardAndMaxSteps(t *testing.T) {
	gw := &scriptedGateway{
		toolStepFn: func(step int, req domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
			if len(req.Tools) == 0 {
				return domain.ToolCompletionResponse{Content: "Stopped duplicate loop cleanly."}, nil
			}
			return domain.ToolCompletionResponse{
				ToolCalls: []domain.ToolCall{
					{ID: "tc_dup", Name: "list_templates", Arguments: json.RawMessage(`{}`)},
				},
			}, nil
		},
	}

	svc := NewService(gw, ProviderDefaults{})
	res, err := svc.Chat(context.Background(), ChatCommand{
		Locale:   "en",
		Provider: "openai",
		APIKey:   "sk-test",
		Content:  sampleResumeJSON(),
		Messages: []domain.ChatMessage{{Role: "user", Content: "List templates"}},
	}, nil)
	if err != nil {
		t.Fatalf("unexpected err: %v", err)
	}
	if res.Steps != 2 || !strings.Contains(res.Reply, "Stopped duplicate loop") {
		t.Fatalf("expected duplicate guard to terminate at step 2, got steps=%d reply=%q", res.Steps, res.Reply)
	}
}

func TestBuiltinChatFallbackProducesCompactDesignProposal(t *testing.T) {
	svc := NewService(&scriptedGateway{}, ProviderDefaults{})
	res, err := svc.Chat(context.Background(), ChatCommand{
		Locale:   "vi",
		Provider: "builtin",
		Content:  sampleResumeJSON(),
		Messages: []domain.ChatMessage{{Role: "user", Content: "Rút gọn CV này vừa khít 1 trang A4"}},
	}, nil)
	if err != nil {
		t.Fatalf("unexpected err: %v", err)
	}
	if res.Provider != "builtin" || len(res.Proposals) != 1 || res.Proposals[0].Kind != "update_design" {
		t.Fatalf("expected builtin compact design proposal, got %+v", res)
	}
}

// The app calls them template suggestions, and which AIs there are to choose from
// differs from server to server.
func TestTemplateAnswerUsesTheNameInTheAppAndNamesNoAI(t *testing.T) {
	svc := NewService(&scriptedGateway{}, ProviderDefaults{})
	for locale, name := range map[string]string{"vi": "Gợi ý theo mẫu", "en": "Template suggestions"} {
		res, err := svc.Chat(context.Background(), ChatCommand{
			Locale:   locale,
			Provider: "builtin",
			Content:  sampleResumeJSON(),
			Messages: []domain.ChatMessage{{Role: "user", Content: "?"}},
		}, nil)
		if err != nil {
			t.Fatalf("unexpected err: %v", err)
		}
		if !strings.Contains(res.Reply, name) {
			t.Errorf("%s: %q is not in the reply %q", locale, name, res.Reply)
		}
		for _, wrong := range []string{"Built-in", "OpenAI", "Gemini", "Ollama", "EzCV AI"} {
			if strings.Contains(res.Reply, wrong) {
				t.Errorf("%s: the reply names %q: %q", locale, wrong, res.Reply)
			}
		}
	}
}

func TestReviewHybridAndFallbackToATSOnly(t *testing.T) {
	gw := &scriptedGateway{
		structuredFn: func(domain.StructuredJSONRequest) (json.RawMessage, error) {
			return json.RawMessage(`{
				"aiScore": 84,
				"summary": "Strong Go stack, needs quantified impact.",
				"strengths": ["Clean Go & PostgreSQL fit"],
				"issues": [{"id":"i1","severity":"warning","category":"impact","section":"experience","title":"Add metrics","message":"Quantify REST API latency/throughput","fixPrompt":"Rewrite Acme bullet with metrics"}]
			}`), nil
		},
	}

	svc := NewService(gw, ProviderDefaults{})
	hybrid, err := svc.Review(context.Background(), ReviewCommand{
		Locale:   "en",
		Provider: "openai",
		APIKey:   "sk-test",
		Content:  sampleResumeJSON(),
		TargetJD: "Go PostgreSQL Engineer",
	})
	if err != nil {
		t.Fatalf("unexpected err: %v", err)
	}
	if hybrid.Mode != "hybrid" || hybrid.AiScore == nil || *hybrid.AiScore != 84 || len(hybrid.Issues) != 1 {
		t.Fatalf("expected hybrid review result, got %+v", hybrid)
	}

	// Fallback when gateway fails
	gw.structuredFn = func(domain.StructuredJSONRequest) (json.RawMessage, error) {
		return nil, errors.New("upstream 503")
	}
	fallback, err := svc.Review(context.Background(), ReviewCommand{
		Locale:   "en",
		Provider: "openai",
		APIKey:   "sk-test",
		Content:  sampleResumeJSON(),
	})
	if err != nil {
		t.Fatalf("expected graceful fallback, got err: %v", err)
	}
	if fallback.Mode != "ats_only" || fallback.CombinedScore != fallback.AtsScore {
		t.Fatalf("expected ats_only fallback, got %+v", fallback)
	}

	// SSRF protection on custom baseUrl
	_, ssrfErr := svc.Review(context.Background(), ReviewCommand{
		Provider: "openai",
		APIKey:   "sk-test",
		BaseURL:  "http://127.0.0.1:8080",
		Content:  sampleResumeJSON(),
	})
	if !errs.IsKind(ssrfErr, errs.KindValidation) {
		t.Fatalf("expected SSRF validation error, got %v", ssrfErr)
	}
}

var numbers = regexp.MustCompile(`\d+`)

// What the templates offer for the CV or a letter holds no figure that is not
// in the CV, the job description or the message.
func TestBuiltinChatInventsNoFigures(t *testing.T) {
	const jd = "Senior Go and PostgreSQL Engineer"
	focus := &domain.FocusContext{Section: "experience", ItemID: "11111111-1111-4111-8111-111111111111", Text: "Built REST APIs in Go"}
	for name, cmd := range map[string]ChatCommand{
		"cover letter":  {Messages: []domain.ChatMessage{{Role: "user", Content: "write a cover letter for my tracker"}}},
		"bullet":        {Messages: []domain.ChatMessage{{Role: "user", Content: "improve this"}}, Focus: focus},
		"summary":       {Messages: []domain.ChatMessage{{Role: "user", Content: "improve this"}}, Focus: &domain.FocusContext{Section: "summary", Text: "Backend engineer building APIs."}},
		"anything else": {Messages: []domain.ChatMessage{{Role: "user", Content: "hello"}}},
	} {
		for _, locale := range []string{"en", "vi"} {
			cmd.Locale, cmd.Content, cmd.TargetJD = locale, sampleResumeJSON(), jd
			res, err := NewService(&scriptedGateway{}, ProviderDefaults{}).Chat(context.Background(), cmd, nil)
			if err != nil || len(res.Proposals) == 0 {
				t.Fatalf("%s: %+v, %v", name, res, err)
			}
			offered := ""
			for _, p := range res.Proposals {
				offered += p.Summary + string(p.Payload)
			}
			if cmd.Focus != nil || name == "cover letter" {
				offered += res.Reply // the other replies count what is in the CV
			}
			for _, number := range numbers.FindAllString(offered, -1) {
				if !strings.Contains(string(sampleResumeJSON())+jd, number) {
					t.Errorf("%s (%s): made up %q in %s", name, locale, number, offered)
				}
			}
			if !strings.Contains(offered, "X%]") {
				t.Errorf("%s (%s): no blank in %s", name, locale, offered)
			}
		}
	}
}
