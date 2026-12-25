package infra

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
)

func newTestGateway() *HTTPCompletionGateway {
	g := NewHTTPCompletionGateway(http.DefaultClient, http.DefaultClient)
	g.retryDelays = []time.Duration{0, 0}
	return g
}

func TestCompleteWithTools_EchoesThoughtSignatureOnNextTurn(t *testing.T) {
	var secondBody []byte
	var calls int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		n := atomic.AddInt32(&calls, 1)
		body, _ := io.ReadAll(r.Body)
		if n == 1 {
			_, _ = w.Write([]byte(`{"choices":[{"message":{"tool_calls":[{"id":"c1","type":"function",` +
				`"extra_content":{"google":{"thought_signature":"SIG-123"}},` +
				`"function":{"name":"get_cv_section","arguments":"{\"name\":\"skills\"}"}}]}}]}`))
			return
		}
		secondBody = body
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"done"}}]}`))
	}))
	defer srv.Close()

	g := newTestGateway()
	req := domain.ToolCompletionRequest{BaseURL: srv.URL, Model: "m", Messages: []domain.ChatMessage{{Role: "user", Content: "hi"}}}
	first, err := g.CompleteWithTools(context.Background(), req)
	if err != nil || len(first.ToolCalls) != 1 {
		t.Fatalf("first turn: %+v err=%v", first, err)
	}

	req.Messages = append(req.Messages,
		domain.ChatMessage{Role: "assistant", ToolCalls: first.ToolCalls},
		domain.ChatMessage{Role: "tool", ToolCallID: "c1", Content: "Go"},
	)
	if _, err := g.CompleteWithTools(context.Background(), req); err != nil {
		t.Fatal(err)
	}

	var sent struct {
		Messages []struct {
			ToolCalls []struct {
				ExtraContent json.RawMessage `json:"extra_content"`
			} `json:"tool_calls"`
		} `json:"messages"`
	}
	if err := json.Unmarshal(secondBody, &sent); err != nil {
		t.Fatal(err)
	}
	if len(sent.Messages) < 2 || len(sent.Messages[1].ToolCalls) != 1 ||
		!strings.Contains(string(sent.Messages[1].ToolCalls[0].ExtraContent), "SIG-123") {
		t.Fatalf("thought signature not echoed back: %s", secondBody)
	}
}

func TestToolCallProviderMetaNotExposedInJSON(t *testing.T) {
	raw, _ := json.Marshal(domain.ToolCall{ID: "c1", Name: "x", Arguments: json.RawMessage(`{}`), ProviderMeta: json.RawMessage(`{"google":{}}`)})
	if strings.Contains(string(raw), "google") {
		t.Fatalf("provider metadata leaked into JSON: %s", raw)
	}
}

func TestCompleteWithTools_RetriesTransientOverload(t *testing.T) {
	var calls int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if atomic.AddInt32(&calls, 1) < 3 {
			w.WriteHeader(http.StatusServiceUnavailable)
			_, _ = w.Write([]byte(`{"error":{"message":"high demand"}}`))
			return
		}
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"ok"}}]}`))
	}))
	defer srv.Close()

	out, err := newTestGateway().CompleteWithTools(context.Background(), domain.ToolCompletionRequest{BaseURL: srv.URL, Model: "m"})
	if err != nil || out.Content != "ok" {
		t.Fatalf("out=%+v err=%v", out, err)
	}
	if calls != 3 {
		t.Fatalf("calls = %d, want 3", calls)
	}
}

func TestCompleteStructuredJSON_GivesUpAfterRetriesAndReportsStatus(t *testing.T) {
	var calls int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&calls, 1)
		w.WriteHeader(http.StatusServiceUnavailable)
		_, _ = w.Write([]byte(`{"error":{"message":"high demand"}}`))
	}))
	defer srv.Close()

	_, _, err := newTestGateway().CompleteStructuredJSON(context.Background(), domain.StructuredJSONRequest{BaseURL: srv.URL, Model: "m"})
	if err == nil || !strings.Contains(err.Error(), "503") || !strings.Contains(err.Error(), "high demand") {
		t.Fatalf("err = %v, want 503 with upstream message", err)
	}
	if calls != 3 {
		t.Fatalf("calls = %d, want 3 (1 + 2 retries)", calls)
	}
}

func TestCompleteOpenAICompatible_DoesNotRetryClientErrors(t *testing.T) {
	var calls int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&calls, 1)
		w.WriteHeader(http.StatusNotFound)
	}))
	defer srv.Close()

	if _, _, err := newTestGateway().CompleteOpenAICompatible(context.Background(), domain.PromptRequest{BaseURL: srv.URL, APIKey: "k", Model: "m", Prompt: "p"}); err == nil {
		t.Fatal("expected error")
	}
	if calls != 1 {
		t.Fatalf("calls = %d, want 1", calls)
	}
}

func TestCompleteGemini_JoinsTextPartsAndSkipsThoughts(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"candidates":[{"content":{"parts":[` +
			`{"text":"thinking...","thought":true},{"text":"Hello, ","thoughtSignature":"x"},{"text":"world"}]}}]}`))
	}))
	defer srv.Close()

	g := newTestGateway()
	g.geminiBaseURL = srv.URL
	out, _, err := g.CompleteGemini(context.Background(), domain.PromptRequest{APIKey: "k", Model: "m", Prompt: "p"})
	if err != nil || out != "Hello, world" {
		t.Fatalf("out=%q err=%v", out, err)
	}
}

func TestRetry_StopsWhenContextCancelled(t *testing.T) {
	var calls int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&calls, 1)
		w.WriteHeader(http.StatusServiceUnavailable)
	}))
	defer srv.Close()

	g := NewHTTPCompletionGateway(http.DefaultClient, http.DefaultClient)
	g.retryDelays = []time.Duration{time.Hour}
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	start := time.Now()
	if _, err := g.CompleteWithTools(ctx, domain.ToolCompletionRequest{BaseURL: srv.URL, Model: "m"}); err == nil {
		t.Fatal("expected error")
	}
	if time.Since(start) > 5*time.Second || calls != 1 {
		t.Fatalf("retry ignored context: calls=%d elapsed=%v", calls, time.Since(start))
	}
}
