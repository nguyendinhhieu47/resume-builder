package infra

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
)

var ownerLimits = domain.CallLimits{MaxOutputTokens: 4096, ReasoningEffort: "minimal", RetryOnlyUncharged: true}

// gatewayCalls is every method, each giving its report and error.
var gatewayCalls = map[string]func(g *HTTPCompletionGateway, ctx context.Context, url string, limits domain.CallLimits) (domain.CallReport, error){
	"prompt": func(g *HTTPCompletionGateway, ctx context.Context, url string, limits domain.CallLimits) (domain.CallReport, error) {
		_, report, err := g.CompleteOpenAICompatible(ctx, domain.PromptRequest{BaseURL: url, Model: "m", Prompt: "p", Limits: limits})
		return report, err
	},
	"gemini": func(g *HTTPCompletionGateway, ctx context.Context, url string, limits domain.CallLimits) (domain.CallReport, error) {
		g.geminiBaseURL = url
		_, report, err := g.CompleteGemini(ctx, domain.PromptRequest{Model: "m", Prompt: "p", Limits: limits})
		return report, err
	},
	"tools": func(g *HTTPCompletionGateway, ctx context.Context, url string, limits domain.CallLimits) (domain.CallReport, error) {
		resp, err := g.CompleteWithTools(ctx, domain.ToolCompletionRequest{BaseURL: url, Model: "m", Limits: limits})
		return domain.CallReport{Usage: resp.Usage, FinishReason: resp.FinishReason}, err
	},
	"json": func(g *HTTPCompletionGateway, ctx context.Context, url string, limits domain.CallLimits) (domain.CallReport, error) {
		_, report, err := g.CompleteStructuredJSON(ctx, domain.StructuredJSONRequest{BaseURL: url, Model: "m", Limits: limits})
		return report, err
	},
}

// Google leaves thinking out of completion_tokens but counts it in the total.
func TestUsage_IncludesThinking(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.Contains(r.URL.Path, "generateContent") {
			_, _ = w.Write([]byte(`{"candidates":[{"content":{"parts":[{"text":"{}"}]}}],
				"usageMetadata":{"promptTokenCount":100,"candidatesTokenCount":20,"thoughtsTokenCount":30,"totalTokenCount":150}}`))
			return
		}
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{}"}}],
			"usage":{"prompt_tokens":100,"completion_tokens":20,"total_tokens":150}}`))
	}))
	defer srv.Close()
	for name, call := range gatewayCalls {
		report, err := call(newTestGateway(), t.Context(), srv.URL, ownerLimits)
		if err != nil || report.Usage != (domain.TokenUsage{PromptTokens: 100, CompletionTokens: 50, TotalTokens: 150}) {
			t.Errorf("%s: usage = %+v, %v", name, report, err)
		}
	}
}

// An answer nobody can use was still paid for.
func TestUsage_GivenNextToAnError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"choices":[],"candidates":[],
			"usage":{"prompt_tokens":100,"completion_tokens":20,"total_tokens":120},
			"usageMetadata":{"promptTokenCount":100,"candidatesTokenCount":20,"totalTokenCount":120}}`))
	}))
	defer srv.Close()
	for name, call := range gatewayCalls {
		report, err := call(newTestGateway(), t.Context(), srv.URL, ownerLimits)
		if err == nil || errors.Is(err, domain.ErrNotCharged) || report.Usage.CompletionTokens != 20 {
			t.Errorf("%s: usage = %+v, %v", name, report, err)
		}
	}

	cut := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{\"summary\":\"cut o"},"finish_reason":"length"}],"usage":{"prompt_tokens":9,"completion_tokens":4096,"total_tokens":4105}}`))
	}))
	defer cut.Close()
	if report, err := gatewayCalls["json"](newTestGateway(), t.Context(), cut.URL, ownerLimits); err == nil || report.Usage.CompletionTokens != 4096 || report.FinishReason != "length" {
		t.Errorf("cut off JSON: usage = %+v, %v", report, err)
	}
}

func TestFinishReason(t *testing.T) {
	var openAI, google string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{}"},"finish_reason":"` + openAI + `"}],
			"candidates":[{"content":{"parts":[{"text":"{}"}]},"finishReason":"` + google + `"}]}`))
	}))
	defer srv.Close()
	for _, reasons := range [][2]string{{"length", "MAX_TOKENS"}, {"stop", "STOP"}} {
		openAI, google = reasons[0], reasons[1]
		for name, call := range gatewayCalls {
			if report, err := call(newTestGateway(), t.Context(), srv.URL, ownerLimits); err != nil || report.FinishReason != openAI {
				t.Errorf("%s: %+v, %v; want %s", name, report, err, openAI)
			}
		}
	}
}

// On the owner's key an error is a status and a name: the text may quote the CV.
func TestErrors_NameWithoutTheText(t *testing.T) {
	var body string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusBadRequest)
		_, _ = w.Write([]byte(body))
	}))
	defer srv.Close()
	for sent, want := range map[string]string{
		`[{"error":{"code":400,"message":"SECRET","status":"INVALID_ARGUMENT"}}]`:           "INVALID_ARGUMENT",
		`{"error":{"code":400,"message":"SECRET","status":"INVALID_ARGUMENT"}}`:             "INVALID_ARGUMENT",
		`{"error":{"message":"SECRET","type":"invalid_request_error","code":null}}`:         "invalid_request_error",
		`{"error":{"message":"SECRET","type":"requests","code":"context_length_exceeded"}}`: "context_length_exceeded",
		`{"error":{"message":"SECRET","type":"the CV says SECRET"}}`:                        "",
		`{"error":"SECRET"}`:  "",
		`<html>SECRET</html>`: "",
		`[]`:                  "",
		``:                    "",
	} {
		body = sent
		for name, call := range gatewayCalls {
			_, err := call(newTestGateway(), t.Context(), srv.URL, ownerLimits)
			var upstream *domain.UpstreamError
			if !errors.As(err, &upstream) || upstream.Status != 400 || upstream.Code != want || strings.Contains(err.Error(), "SECRET") || !errors.Is(err, domain.ErrNotCharged) {
				t.Errorf("%s, %s: %v; want %q", name, sent, err, want)
			}
			if _, err := call(newTestGateway(), t.Context(), srv.URL, domain.CallLimits{}); !strings.Contains(err.Error(), "400: "+sent) && sent != "" {
				t.Errorf("%s, own key: %v, want the text as before", name, err)
			}
		}
	}
}

func TestLimits_AreSentOnlyWhenSet(t *testing.T) {
	var body map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body = nil
		_ = json.NewDecoder(r.Body).Decode(&body)
	}))
	defer srv.Close()
	for name, call := range gatewayCalls {
		_, _ = call(newTestGateway(), t.Context(), srv.URL, domain.CallLimits{})
		for _, field := range []string{"max_tokens", "reasoning_effort", "generationConfig"} {
			if _, ok := body[field]; ok || body == nil {
				t.Errorf("%s without limits sent %s: %v", name, field, body)
			}
		}
		_, _ = call(newTestGateway(), t.Context(), srv.URL, ownerLimits)
		if name == "gemini" {
			config, _ := body["generationConfig"].(map[string]any)
			thinking, _ := config["thinkingConfig"].(map[string]any)
			if config["maxOutputTokens"] != 4096.0 || thinking["thinkingLevel"] != "minimal" {
				t.Errorf("gemini sent %v", body)
			}
		} else if body["max_tokens"] != 4096.0 || body["reasoning_effort"] != "minimal" {
			t.Errorf("%s sent %v", name, body)
		}
	}
}

func TestErrors_SayWhetherTheyMayCost(t *testing.T) {
	var calls atomic.Int32
	serve := func(h http.HandlerFunc) string {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			calls.Add(1)
			_, _ = io.Copy(io.Discard, r.Body)
			h(w, r)
		}))
		t.Cleanup(srv.Close)
		return srv.URL
	}
	closed := httptest.NewServer(http.NotFoundHandler())
	closed.Close()

	for name, tc := range map[string]struct {
		url      string
		free     bool
		attempts int32
	}{
		"refused":     {serve(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusBadRequest) }), true, 1},
		"overloaded":  {serve(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusServiceUnavailable) }), true, 3},
		"not reached": {closed.URL, true, 0},
		// The service may have worked on it, so a second try could cost twice.
		"connection lost": {serve(func(http.ResponseWriter, *http.Request) { panic(http.ErrAbortHandler) }), false, 1},
		"answer cut off": {serve(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Length", "1000")
			_, _ = w.Write([]byte(`{"choices":[`))
		}), false, 1},
	} {
		for method, call := range gatewayCalls {
			calls.Store(0)
			_, err := call(newTestGateway(), t.Context(), tc.url, ownerLimits)
			if err == nil || errors.Is(err, domain.ErrNotCharged) != tc.free || calls.Load() != tc.attempts {
				t.Errorf("%s, %s: %d attempts, err = %v; want %d, not charged %v", name, method, calls.Load(), err, tc.attempts, tc.free)
			}
		}
	}

	// The person's own key: tried again as before.
	calls.Store(0)
	lost := serve(func(http.ResponseWriter, *http.Request) { panic(http.ErrAbortHandler) })
	if _, err := gatewayCalls["tools"](newTestGateway(), t.Context(), lost, domain.CallLimits{}); err == nil || calls.Load() != 3 {
		t.Errorf("own key: %d attempts, %v", calls.Load(), err)
	}
}

func TestErrors_StoppedMidwayMayCost(t *testing.T) {
	reached := make(chan struct{}, 1)
	srv := httptest.NewServer(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		_, _ = io.Copy(io.Discard, r.Body)
		reached <- struct{}{}
		<-r.Context().Done()
	}))
	defer srv.Close()
	for name, call := range gatewayCalls {
		ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
		go func() { <-reached; cancel() }()
		if _, err := call(newTestGateway(), ctx, srv.URL, ownerLimits); err == nil || errors.Is(err, domain.ErrNotCharged) {
			t.Errorf("%s: err = %v, want one that may have cost", name, err)
		}
	}
}

// The bound on the input is only worth something if the body that is sent
// never exceeds it.
func TestCallSize_CoversWhatIsSent(t *testing.T) {
	var sent int
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		sent = len(raw)
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{}"}}]}`))
	}))
	defer srv.Close()
	const text = "<b>Kỹ sư & \"nhà văn\"</b>\n\x01\xff\u2028 工程师"
	for _, model := range []string{"m", strings.Repeat("model", 40)} {
		messages := []domain.ChatMessage{{Role: "system", Content: text}, {Role: "user", Content: strings.Repeat(text, 50)}}
		check := func(name string, size int, err error) {
			t.Helper()
			if err != nil || sent > size || sent < size/2 {
				t.Errorf("%s: %d bytes sent, estimated %d, %v", name, sent, size, err)
			}
		}
		_, _, err := newTestGateway().CompleteStructuredJSON(t.Context(), domain.StructuredJSONRequest{
			BaseURL: srv.URL, Model: model, SystemPrompt: messages[0].Content, UserPrompt: messages[1].Content, Limits: ownerLimits,
		})
		check("json", domain.CallSize(model, messages, nil), err)

		messages[0].Content = domain.AssistSystemPrompt
		_, _, err = newTestGateway().CompleteOpenAICompatible(t.Context(), domain.PromptRequest{
			BaseURL: srv.URL, Model: model, Prompt: messages[1].Content, Limits: ownerLimits,
		})
		check("prompt", domain.CallSize(model, messages, nil), err)

		var many []domain.ToolCall
		for range 30 {
			many = append(many, domain.ToolCall{ID: "c", Name: "n", Arguments: json.RawMessage(`{"a":"<\"&"}`), ProviderMeta: json.RawMessage(`{"google": {"thought_signature":"<abc>"}}`)})
		}
		messages = append(messages, domain.ChatMessage{Role: "assistant", ToolCalls: many})
		for range 30 {
			messages = append(messages, domain.ChatMessage{Role: "tool", ToolCallID: "c", Content: "{}"})
		}
		var tools []domain.ToolDefinition
		for range 30 {
			tools = append(tools, domain.ToolDefinition{Name: "t", Description: text, Parameters: map[string]any{"type": "object"}})
		}
		_, err = newTestGateway().CompleteWithTools(t.Context(), domain.ToolCompletionRequest{
			BaseURL: srv.URL, Model: model, Messages: messages, Tools: tools, Limits: ownerLimits,
		})
		check("tools", domain.CallSize(model, messages, tools), err)
	}
}
