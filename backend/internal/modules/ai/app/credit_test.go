package app

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"reflect"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// guard is a CreditGuard that writes down what it was asked.
type guard struct {
	t       *testing.T
	refusal error
	failing error

	features  []string
	settled   int
	delivered bool
	usage     domain.TokenUsage
	cost      int64
}

var (
	holder    = uuid.New()
	requestID = uuid.New()
)

func (g *guard) Hold(_ context.Context, userID uuid.UUID, feature string) (uuid.UUID, error) {
	if userID != holder {
		g.t.Errorf("held for %s, want the caller", userID)
	}
	g.features = append(g.features, feature)
	return requestID, g.refusal
}

func (g *guard) Settle(ctx context.Context, id uuid.UUID, delivered bool, usage domain.TokenUsage, cost int64) error {
	if ctx.Err() != nil || id != requestID {
		g.t.Errorf("Settle(%v, %s): want a live context and the held request", ctx.Err(), id)
	}
	g.settled++
	g.delivered, g.usage, g.cost = delivered, usage, cost
	return g.failing
}

// expect also checks that exactly one credit was taken and settled.
func (g *guard) expect(feature string, delivered bool, cost int64) {
	g.t.Helper()
	if !reflect.DeepEqual(g.features, []string{feature}) || g.settled != 1 || g.delivered != delivered || g.cost != cost {
		g.t.Errorf("held for %v, settled %d times: delivered %v, cost %d; want %s once, %v, %d",
			g.features, g.settled, g.delivered, g.cost, feature, delivered, cost)
	}
}

func ownerService(t *testing.T, gw domain.CompletionGateway) (*Service, *guard) {
	t.Helper()
	g := &guard{t: t}
	s := NewService(gw, ownerDefaults(t)).WithCredits(g)
	s.SetLogger(slog.New(slog.DiscardHandler))
	return s, g
}

type toolStep = func(req domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error)

// steps answers one call after the other; one more call fails the test.
func steps(t *testing.T, all ...toolStep) *scriptedGateway {
	t.Helper()
	return &scriptedGateway{toolStepFn: func(step int, req domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
		if step > len(all) {
			t.Fatalf("call %d was made, want %d", step, len(all))
		}
		if req.APIKey != "owner-gemini" || req.Model != "gemini-3.5-flash-lite" || req.BaseURL != geminiDefaultBaseURL || req.ClientSupplied ||
			req.Limits != (domain.CallLimits{MaxOutputTokens: 4096, ReasoningEffort: "minimal", RetryOnlyUncharged: true}) {
			t.Errorf("call %d = %+v", step, req)
		}
		return all[step-1](req)
	}}
}

// used is a call that cost 800 micro-USD.
var used = domain.TokenUsage{PromptTokens: 1_000, CompletionTokens: 200, TotalTokens: 1_200}

func answer(text string) toolStep {
	return func(domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
		return domain.ToolCompletionResponse{Content: text, Usage: used}, nil
	}
}

func failure(err error) toolStep {
	return func(domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
		return domain.ToolCompletionResponse{}, err
	}
}

func propose(usage domain.TokenUsage) toolStep {
	return func(domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
		return domain.ToolCompletionResponse{Usage: usage, ToolCalls: []domain.ToolCall{{
			ID: "c", Name: "patch_cv_content",
			Arguments: json.RawMessage(`{"summary":"s","patch":{"personalInfo":{"summary":"Backend engineer."}}}`),
		}}}, nil
	}
}

func look(usage domain.TokenUsage) toolStep {
	return func(domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
		return domain.ToolCompletionResponse{Usage: usage, ToolCalls: []domain.ToolCall{{ID: "c", Name: "analyze_ats", Arguments: json.RawMessage(`{}`)}}}, nil
	}
}

func ezcvChat() ChatCommand {
	return ChatCommand{
		UserID: holder, Provider: "ezcv", APIKey: "client-key", Model: "client-model", BaseURL: "https://attacker.example",
		Locale: "en", Content: sampleResumeJSON(), Messages: []domain.ChatMessage{{Role: "user", Content: "Tailor my summary"}},
	}
}

// worstOf is what the first call of cmd counts for while nobody knows its use.
func worstOf(t *testing.T, cmd ChatCommand) int64 {
	t.Helper()
	in := newChatInput(cmd, newAgentSessionState(cmd.Content, cmd.DesignConfig, cmd.TemplateID, cmd.TargetJD))
	in.wholeCV = true
	return geminiPrice.WorstCase(domain.CallSize("gemini-3.5-flash-lite", in.messages(), AssistantToolDefinitions()))
}

func TestChat_WhatBecomesOfTheCredit(t *testing.T) {
	overloaded := errors.Join(errors.New("upstream status 503"), domain.ErrNotCharged)
	lost := errors.New("upstream request failed")
	expensive := domain.TokenUsage{PromptTokens: 30_000, CompletionTokens: 1_000, TotalTokens: 31_000} // 11,500 micro-USD
	worst := worstOf(t, ezcvChat())

	for name, tc := range map[string]struct {
		steps  []toolStep
		spent  bool
		cost   int64
		events string // without repeats
	}{
		"text":                       {[]toolStep{answer("Looks good.")}, true, 800, "status delta credit done"},
		"proposal and text":          {[]toolStep{propose(used), answer("Done.")}, true, 1_600, "status tool_start tool_done proposal delta credit done"},
		"proposal without text":      {[]toolStep{propose(used), answer("")}, true, 1_600, "status tool_start tool_done proposal delta credit done"},
		"overloaded":                 {[]toolStep{failure(overloaded)}, false, 0, "status credit error"},
		"lost":                       {[]toolStep{failure(lost)}, false, worst, "status credit error"},
		"proposal, then overloaded":  {[]toolStep{propose(used), failure(overloaded)}, true, 800, "status tool_start tool_done proposal credit error"},
		"tool, then overloaded":      {[]toolStep{look(used), failure(overloaded)}, false, 800, "status tool_start tool_done credit error"},
		"empty":                      {[]toolStep{answer(" \n")}, false, 800, "status credit error"},
		"proposal at the cost limit": {[]toolStep{propose(expensive)}, true, 11_500, "status tool_start tool_done proposal delta credit done"},
		"nothing at the cost limit":  {[]toolStep{look(expensive)}, false, 11_500, "status tool_start tool_done credit error"},
		"the same tool twice":        {[]toolStep{look(used), look(used), answer("Fine.")}, true, 2_400, "status tool_start tool_done delta credit done"},
		"the same tool, no summary":  {[]toolStep{look(used), look(used), answer("")}, false, 2_400, "status tool_start tool_done credit error"},
	} {
		t.Run(name, func(t *testing.T) {
			s, g := ownerService(t, steps(t, tc.steps...))
			var events []string
			_, err := s.Chat(t.Context(), ezcvChat(), func(ev domain.ChatEvent) error {
				if len(events) == 0 || events[len(events)-1] != ev.Type {
					events = append(events, ev.Type)
				}
				switch ev.Type {
				case "credit":
					want := domain.CreditReturned
					if tc.spent {
						want = domain.CreditSpent
					}
					if ev.Outcome != want || g.settled != 1 {
						t.Errorf("credit event %q after %d settlements, want %q", ev.Outcome, g.settled, want)
					}
				case "error":
					if ev.Code != "AI_FAILED" || ev.Error == "" {
						t.Errorf("error event = %+v", ev)
					}
				default:
					if ev.Provider != "ezcv" {
						t.Errorf("%s event from %q", ev.Type, ev.Provider)
					}
				}
				return nil
			})
			if got := strings.Join(events, " "); got != tc.events {
				t.Errorf("events = %s, want %s", got, tc.events)
			}
			if failed := strings.HasSuffix(tc.events, "error"); (err != nil) != failed {
				t.Errorf("err = %v", err)
			}
			g.expect("chat", tc.spent, tc.cost)
		})
	}
}

// Stop and a lost connection look the same: the request's context ends.
func TestChat_Stopped(t *testing.T) {
	var stop context.CancelFunc
	stopping := func(next toolStep) toolStep {
		return func(req domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
			stop()
			return next(req)
		}
	}
	run := func(emit func(domain.ChatEvent), all ...toolStep) *guard {
		var ctx context.Context
		ctx, stop = context.WithCancel(t.Context())
		defer stop()
		s, g := ownerService(t, steps(t, all...))
		_, _ = s.Chat(ctx, ezcvChat(), func(ev domain.ChatEvent) error {
			if emit != nil {
				emit(ev)
			}
			return nil
		})
		return g
	}

	run(nil, stopping(failure(context.Canceled))).expect("chat", false, worstOf(t, ezcvChat()))
	run(nil, stopping(answer("Looks good."))).expect("chat", false, 800)
	run(nil, stopping(propose(used))).expect("chat", false, 800)
	// Gone while the first proposal was on its way.
	run(func(ev domain.ChatEvent) {
		if ev.Type == "proposal" {
			stop()
		}
	}, propose(used)).expect("chat", false, 800)

	// The proposal had arrived. The second call may cost its worst case.
	g := run(nil, propose(used), stopping(failure(context.Canceled)))
	if g.cost < 800+10_240 {
		t.Errorf("cost = %d, want the first call and the worst case of the second", g.cost)
	}
	g.expect("chat", true, g.cost)
}

// A write that fails ends the request at once: nobody reads what comes next.
func TestChat_WritingFails(t *testing.T) {
	for at, spent := range map[string]bool{"status": false, "proposal": false, "delta": true} {
		s, g := ownerService(t, &scriptedGateway{toolStepFn: func(step int, req domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
			if step == 1 {
				return propose(used)(req)
			}
			return answer("Done.")(req)
		}})
		sent := 0
		_, _ = s.Chat(t.Context(), ezcvChat(), func(ev domain.ChatEvent) error {
			if sent < 0 {
				t.Errorf("%s was sent after %s failed", ev.Type, at)
			}
			if ev.Type == at {
				sent = -1
				return errors.New("broken pipe")
			}
			return nil
		})
		cost := map[string]int64{"status": 0, "proposal": 800, "delta": 1_600}[at]
		g.expect("chat", spent, cost)
	}
}

func TestCredit_SettledOnPanic(t *testing.T) {
	boom := func() { panic("boom") }
	gw := &scriptedGateway{
		toolStepFn: func(int, domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
			boom()
			return domain.ToolCompletionResponse{}, nil
		},
		structuredFn: func(domain.StructuredJSONRequest) (json.RawMessage, error) { boom(); return nil, nil },
		promptFn:     func(domain.PromptRequest) (string, domain.TokenUsage, error) { boom(); return "", used, nil },
	}
	for feature, run := range map[string]func(*Service){
		"chat":   func(s *Service) { _, _ = s.Chat(t.Context(), ezcvChat(), nil) },
		"assist": func(s *Service) { _, _ = s.Assist(t.Context(), ezcvAssist()) },
		"review": func(s *Service) { _, _ = s.Review(t.Context(), ezcvReview()) },
	} {
		s, g := ownerService(t, gw)
		func() {
			defer func() {
				if recover() == nil {
					t.Errorf("%s: the panic was swallowed", feature)
				}
			}()
			run(s)
		}()
		if g.cost < 10_240 {
			t.Errorf("%s: cost = %d, want the worst case", feature, g.cost)
		}
		g.expect(feature, false, g.cost)
	}
}

func TestCredit_RefusalPassesThrough(t *testing.T) {
	refusal := errs.PaymentRequired("CREDITS_EXHAUSTED", "No credits left")
	refusal.Meta = map[string]any{"resumesAt": "2027-01-01"}
	s, g := ownerService(t, nil) // any call panics
	g.refusal = refusal
	_, chatErr := s.Chat(t.Context(), ezcvChat(), func(ev domain.ChatEvent) error {
		t.Errorf("event %s before the refusal", ev.Type)
		return nil
	})
	_, assistErr := s.Assist(t.Context(), ezcvAssist())
	_, reviewErr := s.Review(t.Context(), ezcvReview())
	for _, err := range []error{chatErr, assistErr, reviewErr} {
		if !errors.Is(err, refusal) {
			t.Errorf("error = %v, want the refusal as it is", err)
		}
	}
	if g.settled != 0 || !reflect.DeepEqual(g.features, []string{"chat", "assist", "review"}) {
		t.Errorf("held for %v, settled %d", g.features, g.settled)
	}

	// Without anybody to count credits nothing runs on the owner's key.
	_, err := NewService(nil, ownerDefaults(t)).Assist(t.Context(), ezcvAssist())
	_ = requireCode(t, err, errs.KindUnavailable, "AI_NOT_CONFIGURED")
}

// The person got the answer; that the books lag behind is not their problem.
func TestCredit_SettlingFails(t *testing.T) {
	s, g := ownerService(t, steps(t, answer("Looks good.")))
	g.failing = errors.New("database gone")
	res, err := s.Chat(t.Context(), ezcvChat(), nil)
	if err != nil || res.Reply != "Looks good." {
		t.Fatalf("chat = %+v, %v", res, err)
	}
	g.expect("chat", true, 800)
}

func ezcvAssist() AssistCommand {
	return AssistCommand{UserID: holder, Provider: "ezcv", APIKey: "client-key", Model: "m", BaseURL: "https://attacker.example",
		Spec: domain.AssistSpec{Action: "draft_cover_letter", Text: "Built APIs", JobDescription: "Go engineer"}}
}

func ezcvReview() ReviewCommand {
	return ReviewCommand{UserID: holder, Provider: "ezcv", APIKey: "client-key", Model: "m", BaseURL: "https://attacker.example",
		Content: sampleResumeJSON(), TargetJD: "Go engineer"}
}

func TestAssist_WhatBecomesOfTheCredit(t *testing.T) {
	for name, tc := range map[string]struct {
		out    string
		usage  domain.TokenUsage
		err    error
		usable bool
		cost   int64
	}{
		"answer":     {" Dear team \n", used, nil, true, 800},
		"empty":      {"\n", used, nil, false, 800},
		"overloaded": {"", domain.TokenUsage{}, domain.ErrNotCharged, false, 0},
		"no choices": {"", used, errors.New("empty completion"), false, 800},
	} {
		s, g := ownerService(t, &scriptedGateway{promptFn: func(req domain.PromptRequest) (string, domain.TokenUsage, error) {
			if req.APIKey != "owner-gemini" || req.Model != "gemini-3.5-flash-lite" || req.BaseURL != geminiDefaultBaseURL || req.Limits.MaxOutputTokens != 4096 {
				t.Errorf("request = %+v", req)
			}
			return tc.out, tc.usage, tc.err
		}})
		got, err := s.Assist(t.Context(), ezcvAssist())
		if tc.usable {
			if err != nil || got.Result != "Dear team" || got.Provider != "ezcv" || got.Credit != "spent" {
				t.Errorf("%s: %+v, %v", name, got, err)
			}
		} else if e := requireCode(t, err, errs.KindBadGateway, "AI_FAILED"); e.Meta["credit"] != domain.CreditReturned || got.Result != "" {
			t.Errorf("%s: %+v, %+v", name, got, e)
		}
		g.expect("assist", tc.usable, tc.cost)
	}

	ctx, stop := context.WithCancel(t.Context())
	s, g := ownerService(t, &scriptedGateway{promptFn: func(domain.PromptRequest) (string, domain.TokenUsage, error) {
		stop()
		return "Dear team", used, nil
	}})
	if got, _ := s.Assist(ctx, ezcvAssist()); got.Credit != "returned" {
		t.Errorf("nobody was there: %+v", got)
	}
	g.expect("assist", false, 800)
}

func TestReview_WhatBecomesOfTheCredit(t *testing.T) {
	for raw, usable := range map[string]bool{
		`{"aiScore":84,"summary":"Strong.","strengths":[],"issues":[]}`: true,
		`{"aiScore":84,"issues":[{"title":"Add metrics"}]}`:             true,
		`{"summary":"No score."}`:                                       false,
		`{"aiScore":84}`:                                                false,
		`{}`:                                                            false,
		`null`:                                                          false,
		`[]`:                                                            false,
		`{"aiScore":"high","summary":"Strong."}`:                        false,
	} {
		s, g := ownerService(t, &scriptedGateway{usage: used, structuredFn: func(domain.StructuredJSONRequest) (json.RawMessage, error) {
			return json.RawMessage(raw), nil
		}})
		got, err := s.Review(t.Context(), ezcvReview())
		if usable {
			if err != nil || got.Mode != "hybrid" || got.Provider != "ezcv" || got.Credit != "spent" || *got.AiScore != 84 {
				t.Errorf("%s: %+v, %v", raw, got, err)
			}
		} else if e := requireCode(t, err, errs.KindBadGateway, "AI_FAILED"); e.Meta["credit"] != domain.CreditReturned || got.Mode != "" {
			t.Errorf("%s: %+v, %+v", raw, got, e)
		}
		g.expect("review", usable, 800)
	}
}

func TestOtherProviders_TakeNoCredit(t *testing.T) {
	gw := &scriptedGateway{
		toolStepFn: func(_ int, req domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
			if req.Limits != (domain.CallLimits{}) || strings.Contains(req.APIKey, "owner") {
				t.Errorf("request = %+v", req)
			}
			return domain.ToolCompletionResponse{}, errors.New("down")
		},
		structuredFn: func(domain.StructuredJSONRequest) (json.RawMessage, error) { return nil, errors.New("down") },
		promptFn: func(domain.PromptRequest) (string, domain.TokenUsage, error) {
			return "", domain.TokenUsage{}, errors.New("down")
		},
	}
	for _, provider := range []string{"", "builtin", "openai", "gemini", "ollama"} {
		s, g := ownerService(t, gw)
		chat, assist, review := ezcvChat(), ezcvAssist(), ezcvReview()
		chat.Provider, assist.Provider, review.Provider = provider, provider, provider
		chat.BaseURL, assist.BaseURL, review.BaseURL = "", "", ""
		var last domain.ChatEvent
		res, err := s.Chat(t.Context(), chat, func(ev domain.ChatEvent) error {
			if ev.Type == "credit" {
				t.Errorf("%q: credit event", provider)
			}
			last = ev
			return nil
		})
		if err != nil || res.Provider != "builtin" || last.Type != "done" {
			t.Errorf("%q: chat = %+v, %v", provider, res, err)
		}
		if got, err := s.Assist(t.Context(), assist); err != nil || got.Provider != "builtin-ats-xyz" || got.Credit != "" {
			t.Errorf("%q: assist = %+v, %v", provider, got, err)
		}
		if got, err := s.Review(t.Context(), review); err != nil || got.Mode != "ats_only" || got.Credit != "" {
			t.Errorf("%q: review = %+v, %v", provider, got, err)
		}
		if len(g.features) != 0 {
			t.Errorf("%q took a credit", provider)
		}
	}
}

func resumeOf(summary string) json.RawMessage {
	raw, _ := json.Marshal(map[string]any{"personalInfo": map[string]any{"summary": summary}})
	return raw
}

func TestInput_IsShortenedInOrder(t *testing.T) {
	const word = "kỹ sư "
	long := func(bytes int) string { return strings.Repeat(word, bytes/len(word)) }
	const question = "Viết lại phần tóm tắt"
	for name, tc := range map[string]struct {
		old, attached, jd, cv int
		// What is left of each: 0 nothing, 1 a part, 2 all of it.
		wantOld, wantAttached, wantJD int
	}{
		"all fits":                 {2_000, 2_000, 2_000, 10_000, 2, 2, 2},
		"old messages first":       {60_000, 2_000, 2_000, 10_000, 1, 2, 2},
		"then attachments":         {4_000, 4_000, 2_000, 39_500, 0, 1, 2},
		"then the job description": {4_000, 1_000, 4_900, 39_500, 0, 0, 1},
	} {
		t.Run(name, func(t *testing.T) {
			cmd := ezcvChat()
			cmd.Content = resumeOf(long(tc.cv))
			cmd.TargetJD = "JD:" + long(tc.jd)
			cmd.Messages = []domain.ChatMessage{{Role: "user", Content: "OLD:" + long(tc.old)}, {Role: "assistant", Content: "Newer."}, {Role: "user", Content: question}}
			cmd.Attachments = []domain.ChatAttachment{{Name: "FILE", Content: long(tc.attached)}}
			s, g := ownerService(t, steps(t, func(req domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
				if size := domain.CallSize(req.Model, req.Messages, req.Tools); size > 48_000 || tc.wantOld < 2 && size < 46_000 {
					t.Errorf("%d bytes, want close to 48,000 at most", size)
				}
				system, last := req.Messages[0].Content, req.Messages[len(req.Messages)-1].Content
				if !strings.Contains(system, string(cmd.Content)) || !strings.HasPrefix(last, question) {
					t.Error("the CV or the question was cut")
				}
				old := ""
				if strings.HasPrefix(req.Messages[1].Content, "OLD:") {
					old = req.Messages[1].Content
				}
				jd := ""
				if at := strings.Index(system, "<target_jd>\nJD:"); at >= 0 {
					jd = system[at:]
				}
				for _, part := range []struct {
					what, text, whole string
					want              int
				}{
					{"old message", old, cmd.Messages[0].Content, tc.wantOld},
					{"attachment", last, cmd.Attachments[0].Content, tc.wantAttached},
					{"job description", jd, strings.TrimSpace(cmd.TargetJD), tc.wantJD},
				} {
					got := 0
					if strings.Contains(part.text, strings.TrimSpace(part.whole)) {
						got = 2
					} else if strings.Contains(part.text, "...[truncated]") {
						got = 1
					}
					if got != part.want {
						t.Errorf("%s: %d left, want %d", part.what, got, part.want)
					}
				}
				for _, m := range req.Messages {
					if !utf8.ValidString(m.Content) || m.Content == "" {
						t.Error("a character was cut in half, or a message is empty")
					}
				}
				return answer("Done.")(req)
			}))
			if _, err := s.Chat(t.Context(), cmd, nil); err != nil {
				t.Fatal(err)
			}
			g.expect("chat", true, 800)
		})
	}
}

// Attachments alone are a question too.
func TestInput_AttachmentWithoutText(t *testing.T) {
	cmd := ezcvChat()
	cmd.Messages = []domain.ChatMessage{{Role: "user", Content: "hi"}, {Role: "user"}}
	cmd.Attachments = []domain.ChatAttachment{{Name: "FILE", Content: "text"}}
	s, _ := ownerService(t, steps(t, func(req domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
		if len(req.Messages) != 3 || !strings.Contains(req.Messages[2].Content, "FILE") {
			t.Errorf("messages = %+v", req.Messages[1:])
		}
		return answer("Done.")(req)
	}))
	if _, err := s.Chat(t.Context(), cmd, nil); err != nil {
		t.Fatal(err)
	}
}

func TestInput_TooLargeTakesNoCredit(t *testing.T) {
	s, g := ownerService(t, nil)
	long := strings.Repeat("a", 48_000)
	chat, assist, review := ezcvChat(), ezcvAssist(), ezcvReview()
	chat.Content, review.Content, assist.Spec.Text = resumeOf(long), resumeOf(long), long
	_, chatErr := s.Chat(t.Context(), chat, nil)
	_, assistErr := s.Assist(t.Context(), assist)
	_, reviewErr := s.Review(t.Context(), review)
	for _, err := range []error{chatErr, assistErr, reviewErr} {
		_ = requireCode(t, err, errs.KindUnprocessable, "AI_INPUT_TOO_LARGE")
	}
	if len(g.features) != 0 {
		t.Errorf("held for %v", g.features)
	}
}

func TestInput_JobDescriptionIsShortened(t *testing.T) {
	jd := strings.Repeat("kỹ sư ", 20_000)
	check := func(size int, prompt string) {
		if size > 48_000 || !utf8.ValidString(prompt) || !strings.Contains(prompt, "kỹ sư") {
			t.Errorf("%d bytes sent", size)
		}
	}
	s, _ := ownerService(t, &scriptedGateway{
		usage: used,
		promptFn: func(req domain.PromptRequest) (string, domain.TokenUsage, error) {
			check(domain.CallSize(req.Model, []domain.ChatMessage{{Content: domain.AssistSystemPrompt}, {Content: req.Prompt}}, nil), req.Prompt)
			return "ok", used, nil
		},
		structuredFn: func(req domain.StructuredJSONRequest) (json.RawMessage, error) {
			check(domain.CallSize(req.Model, []domain.ChatMessage{{Content: req.SystemPrompt}, {Content: req.UserPrompt}}, nil), req.UserPrompt)
			if !strings.Contains(req.UserPrompt, strings.Repeat("b", 42_000)) {
				t.Error("the CV was cut")
			}
			return json.RawMessage(`{"aiScore":1,"summary":"s"}`), nil
		},
	})
	assist, review := ezcvAssist(), ezcvReview()
	assist.Spec.JobDescription, review.TargetJD, review.Content = jd, jd, resumeOf(strings.Repeat("b", 42_000))
	if _, err := s.Assist(t.Context(), assist); err != nil {
		t.Error(err)
	}
	if _, err := s.Review(t.Context(), review); err != nil {
		t.Error(err)
	}
}
