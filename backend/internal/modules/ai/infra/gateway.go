package infra

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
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
// final answer becomes an error carrying the status and a short body snippet
// (provider error messages never echo the API key, which travels in a header).
// On success the caller owns resp.Body.
func (g *HTTPCompletionGateway) postJSON(ctx context.Context, client *http.Client, endpoint string, body []byte, headers map[string]string) (*http.Response, error) {
	for attempt := 0; ; attempt++ {
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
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
		case doErr != nil:
			failure = fmt.Errorf("upstream request failed")
		case resp.StatusCode < 300:
			return resp, nil
		default:
			snippet, _ := io.ReadAll(io.LimitReader(resp.Body, upstreamErrorSnippet))
			_ = resp.Body.Close()
			failure = fmt.Errorf("upstream status %d: %s", resp.StatusCode, strings.TrimSpace(string(snippet)))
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

func (g *HTTPCompletionGateway) CompleteOpenAICompatible(ctx context.Context, baseURL, apiKey, model, prompt string, clientSupplied bool) (string, error) {
	payload := map[string]any{
		"model": model,
		"messages": []map[string]string{
			{"role": "system", "content": "You are an expert technical recruiter and Harvard ATS resume editor."},
			{"role": "user", "content": prompt},
		},
		"temperature": 0.4,
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}

	resp, err := g.postJSON(ctx, g.clientFor(clientSupplied), baseURL+"/chat/completions", raw, bearer(apiKey))
	if err != nil {
		return "", err
	}
	defer func() { _ = resp.Body.Close() }()

	var parsed struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&parsed); err != nil || len(parsed.Choices) == 0 {
		return "", fmt.Errorf("empty completion")
	}
	return parsed.Choices[0].Message.Content, nil
}

func (g *HTTPCompletionGateway) CompleteGemini(ctx context.Context, apiKey, model, prompt string) (string, error) {
	endpoint := fmt.Sprintf(
		"%s/v1beta/models/%s:generateContent",
		strings.TrimRight(g.geminiBaseURL, "/"),
		url.PathEscape(model),
	)
	payload := map[string]any{
		"contents": []map[string]any{
			{"parts": []map[string]string{{"text": prompt}}},
		},
	}
	raw, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}

	resp, err := g.postJSON(ctx, g.clientFor(false), endpoint, raw, map[string]string{"x-goog-api-key": apiKey})
	if err != nil {
		return "", fmt.Errorf("gemini: %w", err)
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
		} `json:"candidates"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&parsed); err != nil || len(parsed.Candidates) == 0 {
		return "", fmt.Errorf("empty gemini response")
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
		return "", fmt.Errorf("empty gemini response")
	}
	return b.String(), nil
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

	raw, err := json.Marshal(payload)
	if err != nil {
		return domain.ToolCompletionResponse{}, err
	}

	endpoint := strings.TrimRight(req.BaseURL, "/") + "/chat/completions"
	resp, err := g.postJSON(ctx, g.clientFor(req.ClientSupplied), endpoint, raw, bearer(req.APIKey))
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
		} `json:"choices"`
		Usage struct {
			PromptTokens     int `json:"prompt_tokens"`
			CompletionTokens int `json:"completion_tokens"`
			TotalTokens      int `json:"total_tokens"`
		} `json:"usage"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 2<<20)).Decode(&parsed); err != nil || len(parsed.Choices) == 0 {
		return domain.ToolCompletionResponse{}, fmt.Errorf("empty tool completion response")
	}

	msg := parsed.Choices[0].Message
	out := domain.ToolCompletionResponse{
		Content: msg.Content,
		Usage: domain.TokenUsage{
			PromptTokens:     parsed.Usage.PromptTokens,
			CompletionTokens: parsed.Usage.CompletionTokens,
			TotalTokens:      parsed.Usage.TotalTokens,
		},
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

func (g *HTTPCompletionGateway) CompleteStructuredJSON(ctx context.Context, req domain.StructuredJSONRequest) (json.RawMessage, error) {
	payload := map[string]any{
		"model": req.Model,
		"messages": []map[string]string{
			{"role": "system", "content": req.SystemPrompt},
			{"role": "user", "content": req.UserPrompt},
		},
		"temperature":     0.2,
		"response_format": map[string]string{"type": "json_object"},
	}

	raw, err := json.Marshal(payload)
	if err != nil {
		return nil, err
	}

	endpoint := strings.TrimRight(req.BaseURL, "/") + "/chat/completions"
	resp, err := g.postJSON(ctx, g.clientFor(req.ClientSupplied), endpoint, raw, bearer(req.APIKey))
	if err != nil {
		return nil, err
	}
	defer func() { _ = resp.Body.Close() }()

	var parsed struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 2<<20)).Decode(&parsed); err != nil || len(parsed.Choices) == 0 {
		return nil, fmt.Errorf("empty structured json response")
	}

	cleaned := stripJSONFences(parsed.Choices[0].Message.Content)
	if !json.Valid([]byte(cleaned)) {
		return nil, fmt.Errorf("invalid structured json payload")
	}
	return json.RawMessage(cleaned), nil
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
