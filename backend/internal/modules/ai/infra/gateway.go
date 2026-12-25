package infra

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptrace"
	"net/url"
	"regexp"
	"strings"
	"sync/atomic"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
)

type HTTPCompletionGateway struct {
	trusted       *http.Client // fixed provider endpoints and the admin Ollama URL
	untrusted     *http.Client // client-supplied base URLs (SSRF-safe)
	geminiBaseURL string
	// retryDelays are the waits before each retry of a transient upstream
	// failure (429, 5xx, network error); its length is the retry count.
	retryDelays []time.Duration
}

// defaultRetryDelays rides out the short "model is experiencing high demand"
// 503s free-tier Gemini keys hit, while keeping a failed chat turn under ~5s.
var defaultRetryDelays = []time.Duration{800 * time.Millisecond, 2 * time.Second}

const upstreamErrorSnippet = 300

var _ domain.CompletionGateway = (*HTTPCompletionGateway)(nil)

func NewHTTPCompletionGateway(trusted, untrusted *http.Client) *HTTPCompletionGateway {
	return &HTTPCompletionGateway{
		trusted:       trusted,
		untrusted:     untrusted,
		geminiBaseURL: "https://generativelanguage.googleapis.com",
		retryDelays:   defaultRetryDelays,
	}
}

func isTransientStatus(code int) bool {
	return code == http.StatusTooManyRequests || code >= 500
}

// postJSON POSTs body to endpoint and retries transient failures. A non-2xx
// final answer becomes a *domain.UpstreamError (provider error messages never
// echo the API key, which travels in a header).
// On success the caller owns resp.Body.
//
// A failure is domain.ErrNotCharged when the service answered with an error
// status or no connection to it was made. With RetryOnlyUncharged nothing else
// is tried again, so the last failure speaks for all attempts.
func (g *HTTPCompletionGateway) postJSON(ctx context.Context, client *http.Client, endpoint string, body []byte, headers map[string]string, limits domain.CallLimits) (*http.Response, error) {
	for attempt := 0; ; attempt++ {
		var connected atomic.Bool
		traced := httptrace.WithClientTrace(ctx, &httptrace.ClientTrace{
			GotConn: func(httptrace.GotConnInfo) { connected.Store(true) },
		})
		req, err := http.NewRequestWithContext(traced, http.MethodPost, endpoint, bytes.NewReader(body))
		if err != nil {
			return nil, err
		}
		req.Header.Set("Content-Type", "application/json")
		for k, v := range headers {
			req.Header.Set(k, v)
		}

		resp, doErr := client.Do(req)
		var failure error
		transient := true
		switch {
		case doErr != nil && connected.Load():
			failure = errors.New("upstream request failed")
			transient = !limits.RetryOnlyUncharged
		case doErr != nil:
			failure = fmt.Errorf("upstream not reached (%w)", domain.ErrNotCharged)
		case resp.StatusCode < 300:
			return resp, nil
		default:
			failure = upstreamError(resp, limits)
			_ = resp.Body.Close()
			transient = isTransientStatus(resp.StatusCode)
		}

		if !transient || attempt >= len(g.retryDelays) || ctx.Err() != nil {
			return nil, failure
		}
		timer := time.NewTimer(g.retryDelays[attempt])
		select {
		case <-ctx.Done():
			timer.Stop()
			return nil, failure
		case <-timer.C:
		}
	}
}

// errorCode is a name such as INVALID_ARGUMENT, never a sentence.
var errorCode = regexp.MustCompile(`^[A-Za-z0-9_.-]{1,64}$`)

// upstreamError reads an error answer. With limits, so on the owner's key, it
// keeps only the name of the error: the message may quote the CV.
func upstreamError(resp *http.Response, limits domain.CallLimits) *domain.UpstreamError {
	failure := &domain.UpstreamError{Status: resp.StatusCode}
	if limits == (domain.CallLimits{}) {
		snippet, _ := io.ReadAll(io.LimitReader(resp.Body, upstreamErrorSnippet))
		failure.Body = strings.TrimSpace(string(snippet))
		return failure
	}

	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 64<<10))
	raw = bytes.TrimSpace(raw)
	type answer struct {
		Error struct {
			// Google names it in status and has a number in code; OpenAI has
			// names in code, which may be null, and type.
			Status any `json:"status"`
			Code   any `json:"code"`
			Type   any `json:"type"`
		} `json:"error"`
	}
	var parsed answer
	if bytes.HasPrefix(raw, []byte("[")) { // Google may wrap it in a list
		var list []answer
		if json.Unmarshal(raw, &list) == nil && len(list) > 0 {
			parsed = list[0]
		}
	} else {
		_ = json.Unmarshal(raw, &parsed)
	}
	for _, field := range []any{parsed.Error.Status, parsed.Error.Code, parsed.Error.Type} {
		if name, ok := field.(string); ok && errorCode.MatchString(name) {
			failure.Code = name
			break
		}
	}
	return failure
}

// setLimits adds the limits to the body of an OpenAI-compatible call. Google and
// OpenAI both take max_tokens; at Google it includes thinking.
func setLimits(payload map[string]any, limits domain.CallLimits) {
	if limits.MaxOutputTokens > 0 {
		payload["max_tokens"] = limits.MaxOutputTokens
	}
	if limits.ReasoningEffort != "" {
		payload["reasoning_effort"] = limits.ReasoningEffort
	}
}

// tokenUsage counts as output everything that is not input. Google leaves
// thinking out of its output count but not out of the total, and charges for it.
func tokenUsage(input, output, total int) domain.TokenUsage {
	return domain.TokenUsage{PromptTokens: input, CompletionTokens: max(0, output, total-input), TotalTokens: total}
}

type openAIUsage struct {
	PromptTokens     int `json:"prompt_tokens"`
	CompletionTokens int `json:"completion_tokens"`
	TotalTokens      int `json:"total_tokens"`
}

func (u openAIUsage) tokens() domain.TokenUsage {
	return tokenUsage(u.PromptTokens, u.CompletionTokens, u.TotalTokens)
}

// openAIText is an answer that holds one text.
type openAIText struct {
	Choices []struct {
		Message struct {
			Content string `json:"content"`
		} `json:"message"`
		FinishReason string `json:"finish_reason"`
	} `json:"choices"`
	Usage openAIUsage `json:"usage"`
}

func (t openAIText) report() domain.CallReport {
	report := domain.CallReport{Usage: t.Usage.tokens()}
	if len(t.Choices) > 0 {
		report.FinishReason = t.Choices[0].FinishReason
	}
	return report
}

func bearer(apiKey string) map[string]string {
	if apiKey == "" {
		return nil
	}
	return map[string]string{"Authorization": "Bearer " + apiKey}
}

func (g *HTTPCompletionGateway) clientFor(clientSupplied bool) *http.Client {
	if clientSupplied {
		return g.untrusted
	}
	return g.trusted
}

func (g *HTTPCompletionGateway) CompleteOpenAICompatible(ctx context.Context, req domain.PromptRequest) (string, domain.CallReport, error) {
	payload := map[string]any{
		"model": req.Model,
		"messages": []map[string]string{
			{"role": "system", "content": domain.AssistSystemPrompt},
			{"role": "user", "content": req.Prompt},
		},
		"temperature": 0.4,
	}
	setLimits(payload, req.Limits)
	raw, err := json.Marshal(payload)
	if err != nil {
		return "", domain.CallReport{}, err
	}

	resp, err := g.postJSON(ctx, g.clientFor(req.ClientSupplied), req.BaseURL+"/chat/completions", raw, bearer(req.APIKey), req.Limits)
	if err != nil {
		return "", domain.CallReport{}, err
	}
	defer func() { _ = resp.Body.Close() }()

	var parsed openAIText
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&parsed); err != nil || len(parsed.Choices) == 0 {
		return "", parsed.report(), fmt.Errorf("empty completion")
	}
	return parsed.Choices[0].Message.Content, parsed.report(), nil
}

func (g *HTTPCompletionGateway) CompleteGemini(ctx context.Context, req domain.PromptRequest) (string, domain.CallReport, error) {
	endpoint := fmt.Sprintf(
		"%s/v1beta/models/%s:generateContent",
		strings.TrimRight(g.geminiBaseURL, "/"),
		url.PathEscape(req.Model),
	)
	payload := map[string]any{
		"contents": []map[string]any{
			{"parts": []map[string]string{{"text": req.Prompt}}},
		},
	}
	config := map[string]any{}
	if req.Limits.MaxOutputTokens > 0 {
		config["maxOutputTokens"] = req.Limits.MaxOutputTokens
	}
	if req.Limits.ReasoningEffort != "" {
		config["thinkingConfig"] = map[string]string{"thinkingLevel": req.Limits.ReasoningEffort}
	}
	if len(config) > 0 {
		payload["generationConfig"] = config
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return "", domain.CallReport{}, err
	}

	resp, err := g.postJSON(ctx, g.clientFor(false), endpoint, raw, map[string]string{"x-goog-api-key": req.APIKey}, req.Limits)
	if err != nil {
		return "", domain.CallReport{}, fmt.Errorf("gemini: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	var parsed struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text    string `json:"text"`
					Thought bool   `json:"thought"`
				} `json:"parts"`
			} `json:"content"`
			FinishReason string `json:"finishReason"`
		} `json:"candidates"`
		UsageMetadata struct {
			PromptTokenCount     int `json:"promptTokenCount"`
			CandidatesTokenCount int `json:"candidatesTokenCount"`
			ThoughtsTokenCount   int `json:"thoughtsTokenCount"`
			TotalTokenCount      int `json:"totalTokenCount"`
		} `json:"usageMetadata"`
	}
	decodeErr := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&parsed)
	reported := parsed.UsageMetadata
	report := domain.CallReport{Usage: tokenUsage(reported.PromptTokenCount, reported.CandidatesTokenCount+reported.ThoughtsTokenCount, reported.TotalTokenCount)}
	if decodeErr != nil || len(parsed.Candidates) == 0 {
		return "", report, fmt.Errorf("empty gemini response")
	}
	report.FinishReason = strings.ToLower(parsed.Candidates[0].FinishReason)
	if report.FinishReason == "max_tokens" {
		report.FinishReason = domain.FinishLength
	}
	// Thinking models may split the answer over several parts and prepend
	// thought summaries; the answer is the non-thought text in order.
	var b strings.Builder
	for _, part := range parsed.Candidates[0].Content.Parts {
		if !part.Thought {
			b.WriteString(part.Text)
		}
	}
	if b.Len() == 0 {
		return "", report, fmt.Errorf("empty gemini response")
	}
	return b.String(), report, nil
}

type openAIMessage struct {
	Role       string           `json:"role"`
	Content    string           `json:"content,omitempty"`
	ToolCallID string           `json:"tool_call_id,omitempty"`
	ToolCalls  []openAIToolCall `json:"tool_calls,omitempty"`
}

type openAIToolCall struct {
	ID       string `json:"id"`
	Type     string `json:"type"`
	Function struct {
		Name      string `json:"name"`
		Arguments string `json:"arguments"`
	} `json:"function"`
	// ExtraContent carries Gemini's thought_signature; Gemini 3+ rejects a
	// follow-up turn (400) whose tool calls do not echo it back.
	ExtraContent json.RawMessage `json:"extra_content,omitempty"`
}

func (g *HTTPCompletionGateway) CompleteWithTools(ctx context.Context, req domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
	msgs := make([]openAIMessage, 0, len(req.Messages))
	for _, m := range req.Messages {
		om := openAIMessage{
			Role:       m.Role,
			Content:    m.Content,
			ToolCallID: m.ToolCallID,
		}
		for _, tc := range m.ToolCalls {
			om.ToolCalls = append(om.ToolCalls, openAIToolCall{
				ID:   tc.ID,
				Type: "function",
				Function: struct {
					Name      string `json:"name"`
					Arguments string `json:"arguments"`
				}{
					Name:      tc.Name,
					Arguments: string(tc.Arguments),
				},
				ExtraContent: tc.ProviderMeta,
			})
		}
		msgs = append(msgs, om)
	}

	tools := make([]map[string]any, 0, len(req.Tools))
	for _, t := range req.Tools {
		tools = append(tools, map[string]any{
			"type": "function",
			"function": map[string]any{
				"name":        t.Name,
				"description": t.Description,
				"parameters":  t.Parameters,
			},
		})
	}

	payload := map[string]any{
		"model":       req.Model,
		"messages":    msgs,
		"temperature": 0.3,
	}
	if len(tools) > 0 {
		payload["tools"] = tools
		payload["tool_choice"] = "auto"
	}
	setLimits(payload, req.Limits)

	raw, err := json.Marshal(payload)
	if err != nil {
		return domain.ToolCompletionResponse{}, err
	}

	endpoint := strings.TrimRight(req.BaseURL, "/") + "/chat/completions"
	resp, err := g.postJSON(ctx, g.clientFor(req.ClientSupplied), endpoint, raw, bearer(req.APIKey), req.Limits)
	if err != nil {
		return domain.ToolCompletionResponse{}, err
	}
	defer func() { _ = resp.Body.Close() }()

	var parsed struct {
		Choices []struct {
			Message struct {
				Content   string           `json:"content"`
				ToolCalls []openAIToolCall `json:"tool_calls"`
			} `json:"message"`
			FinishReason string `json:"finish_reason"`
		} `json:"choices"`
		Usage openAIUsage `json:"usage"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 2<<20)).Decode(&parsed); err != nil || len(parsed.Choices) == 0 {
		return domain.ToolCompletionResponse{Usage: parsed.Usage.tokens()}, fmt.Errorf("empty tool completion response")
	}

	msg := parsed.Choices[0].Message
	out := domain.ToolCompletionResponse{
		Content:      msg.Content,
		Usage:        parsed.Usage.tokens(),
		FinishReason: parsed.Choices[0].FinishReason,
	}
	for i, tc := range msg.ToolCalls {
		callID := strings.TrimSpace(tc.ID)
		if callID == "" {
			callID = fmt.Sprintf("call_%d", i)
		}
		args := json.RawMessage(strings.TrimSpace(tc.Function.Arguments))
		if len(args) == 0 {
			args = json.RawMessage(`{}`)
		}
		var meta json.RawMessage
		if len(tc.ExtraContent) > 0 && string(tc.ExtraContent) != "null" {
			meta = tc.ExtraContent
		}
		out.ToolCalls = append(out.ToolCalls, domain.ToolCall{
			ID:           callID,
			Name:         tc.Function.Name,
			Arguments:    args,
			ProviderMeta: meta,
		})
	}
	return out, nil
}

func (g *HTTPCompletionGateway) CompleteStructuredJSON(ctx context.Context, req domain.StructuredJSONRequest) (json.RawMessage, domain.CallReport, error) {
	payload := map[string]any{
		"model": req.Model,
		"messages": []map[string]string{
			{"role": "system", "content": req.SystemPrompt},
			{"role": "user", "content": req.UserPrompt},
		},
		"temperature":     0.2,
		"response_format": map[string]string{"type": "json_object"},
	}
	setLimits(payload, req.Limits)

	raw, err := json.Marshal(payload)
	if err != nil {
		return nil, domain.CallReport{}, err
	}

	endpoint := strings.TrimRight(req.BaseURL, "/") + "/chat/completions"
	resp, err := g.postJSON(ctx, g.clientFor(req.ClientSupplied), endpoint, raw, bearer(req.APIKey), req.Limits)
	if err != nil {
		return nil, domain.CallReport{}, err
	}
	defer func() { _ = resp.Body.Close() }()

	var parsed openAIText
	if err := json.NewDecoder(io.LimitReader(resp.Body, 2<<20)).Decode(&parsed); err != nil || len(parsed.Choices) == 0 {
		return nil, parsed.report(), fmt.Errorf("empty structured json response")
	}

	cleaned := stripJSONFences(parsed.Choices[0].Message.Content)
	if !json.Valid([]byte(cleaned)) {
		return nil, parsed.report(), fmt.Errorf("invalid structured json payload")
	}
	return json.RawMessage(cleaned), parsed.report(), nil
}

func stripJSONFences(raw string) string {
	s := strings.TrimSpace(raw)
	if strings.HasPrefix(s, "```") {
		if idx := strings.Index(s, "\n"); idx >= 0 {
			s = s[idx+1:]
		}
		if end := strings.LastIndex(s, "```"); end >= 0 {
			s = s[:end]
		}
	}
	return strings.TrimSpace(s)
}
