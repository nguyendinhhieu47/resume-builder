//go:build integration

package app

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

const aiAPI = "/api/v1/ai"

// aiStub stands in for Google. The test answers one call at a time with it.
type aiStub struct {
	answer atomic.Pointer[http.HandlerFunc]
	calls  atomic.Int32
}

func (s *aiStub) next(h http.HandlerFunc) { s.answer.Store(&h) }

type roundTripper func(*http.Request) (*http.Response, error)

func (f roundTripper) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

// stubAI sends every call to Google to a stub and refuses the other AI services,
// so that no test reaches a real one.
func stubAI(t *testing.T) *aiStub {
	t.Helper()
	stub := &aiStub{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		stub.calls.Add(1)
		if r.URL.Path != "/v1beta/openai/chat/completions" || r.Header.Get("Authorization") != "Bearer owner-key" {
			t.Errorf("AI call to %s with the wrong key", r.URL.Path)
		}
		(*stub.answer.Load())(w, r)
	}))
	t.Cleanup(srv.Close)
	target, err := url.Parse(srv.URL)
	if err != nil {
		t.Fatal(err)
	}
	real := http.DefaultTransport
	http.DefaultTransport = roundTripper(func(r *http.Request) (*http.Response, error) {
		switch r.URL.Hostname() {
		case "127.0.0.1":
			return real.RoundTrip(r)
		case "generativelanguage.googleapis.com":
			r = r.Clone(r.Context())
			r.URL.Scheme, r.URL.Host = target.Scheme, target.Host
			return real.RoundTrip(r)
		}
		t.Errorf("a request to %s", r.URL.Hostname())
		return nil, errors.New("no other service in tests")
	})
	t.Cleanup(func() { http.DefaultTransport = real })
	return stub
}

func says(content string) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"choices": []any{map[string]any{"message": map[string]any{"content": content}}},
			"usage":   map[string]any{"prompt_tokens": 1000, "completion_tokens": 150, "total_tokens": 1200},
		})
	}
}

type aiRequestRow struct {
	Feature, State, Model string
	Input, Output         int
	Cost                  int64
}

func lastAIRequest(t *testing.T, pool *pgxpool.Pool) (row aiRequestRow) {
	t.Helper()
	if err := pool.QueryRow(t.Context(), `SELECT feature, state, model, input_tokens, output_tokens, cost_micros
		FROM ai_requests ORDER BY created_at DESC LIMIT 1`).Scan(&row.Feature, &row.State, &row.Model, &row.Input, &row.Output, &row.Cost); err != nil {
		t.Fatal(err)
	}
	return row
}

const chatBody = `{"provider":"ezcv","apiKey":"client-key","model":"client-model","baseUrl":"https://attacker.example","locale":"en",
	"messages":[{"role":"user","content":"Is my CV fine?"}],"content":{"personalInfo":{"fullName":"An"}}}`

func TestRouter_EzCVAISpendsAndReturnsCredits(t *testing.T) {
	t.Setenv("GEMINI_API_KEY", "owner-key")
	t.Setenv("OPENAI_API_KEY", "other-owner-key")
	stub := stubAI(t)
	c, pool := newAPIClient(t)
	srv := httptest.NewServer(c.router)
	defer srv.Close()

	guest, _ := c.call(http.MethodPost, authAPI+"/guest", "", "", http.StatusCreated)["accessToken"].(string)
	if got := c.call(http.MethodPost, aiAPI+"/chat", guest, chatBody, http.StatusForbidden); got["code"] != "REGISTRATION_REQUIRED" {
		t.Fatalf("guest = %v", got)
	}
	token, id := signUp(t, c, "an@example.com")
	confirm(t, pool, id)
	free := func(want float64) {
		t.Helper()
		if got := c.call(http.MethodGet, billingAPI+"/credits", token, "", http.StatusOK); got["free"] != want {
			t.Fatalf("credits = %v, want %v free", got, want)
		}
	}
	free(3)

	for _, body := range []string{
		`{"provider":"openai","messages":[{"role":"user","content":"hi"}]}`,
		`{"provider":"gemini","model":"gemini-3.5-flash-lite","messages":[{"role":"user","content":"hi"}]}`,
	} {
		for _, path := range []string{"/chat", "/assist", "/review"} {
			if got := c.call(http.MethodPost, aiAPI+path, token, body, http.StatusUnprocessableEntity); got["code"] != "API_KEY_REQUIRED" {
				t.Fatalf("%s = %v", path, got)
			}
		}
	}
	if stub.calls.Load() != 0 {
		t.Fatalf("%d AI calls before anybody paid", stub.calls.Load())
	}

	// chat gives the events of a whole answer.
	chat := func(ctx context.Context) (events []map[string]any, err error) {
		t.Helper()
		req, _ := http.NewRequestWithContext(ctx, http.MethodPost, srv.URL+aiAPI+"/chat", strings.NewReader(chatBody))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+token)
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			return nil, err
		}
		defer func() { _ = resp.Body.Close() }()
		if resp.StatusCode != http.StatusOK || !strings.HasPrefix(resp.Header.Get("Content-Type"), "text/event-stream") {
			raw, _ := io.ReadAll(resp.Body)
			t.Fatalf("chat: %d %s", resp.StatusCode, raw)
		}
		lines := bufio.NewScanner(resp.Body)
		for lines.Scan() {
			if data, ok := strings.CutPrefix(lines.Text(), "data: "); ok {
				ev := map[string]any{}
				if err := json.Unmarshal([]byte(data), &ev); err != nil {
					t.Fatal(err)
				}
				events = append(events, ev)
			}
		}
		return events, lines.Err()
	}
	ending := func(events []map[string]any) string {
		var last []map[string]any
		if len(events) >= 2 {
			last = events[len(events)-2:]
		}
		raw, _ := json.Marshal(last)
		return string(raw)
	}

	stub.next(says("It is fine."))
	events, err := chat(t.Context())
	if got := ending(events); err != nil || got != `[{"outcome":"spent","type":"credit"},{"provider":"ezcv","type":"done"}]` {
		t.Fatalf("answer = %s, %v", got, err)
	}
	// 200 tokens out, thinking included.
	if got := lastAIRequest(t, pool); got != (aiRequestRow{"chat", "spent", "gemini-3.5-flash-lite", 1000, 200, 800}) {
		t.Fatalf("request = %+v", got)
	}
	free(2)

	stub.next(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusBadRequest) })
	events, err = chat(t.Context())
	if got := ending(events); err != nil || got != `[{"outcome":"returned","type":"credit"},{"code":"AI_FAILED","error":"AI provider request failed","type":"error"}]` {
		t.Fatalf("failure = %s, %v", got, err)
	}
	if got := lastAIRequest(t, pool); got.State != "returned" || got.Cost != 0 {
		t.Fatalf("request = %+v", got)
	}
	for _, path := range []string{"/assist", "/review"} {
		if got := c.call(http.MethodPost, aiAPI+path, token, chatBody, http.StatusBadGateway); got["code"] != "AI_FAILED" || got["credit"] != "returned" {
			t.Fatalf("%s = %v", path, got)
		}
	}
	free(2)

	// An answer that ran into the output limit is of no use, but it was paid for.
	stub.next(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"Dear te"},"finish_reason":"length"}],
			"usage":{"prompt_tokens":1000,"completion_tokens":4096,"total_tokens":5096}}`))
	})
	if got := c.call(http.MethodPost, aiAPI+"/assist", token, `{"provider":"ezcv","text":"Built APIs"}`, http.StatusBadGateway); got["code"] != "AI_FAILED" || got["credit"] != "returned" {
		t.Fatalf("endless answer = %v", got)
	}
	if got := lastAIRequest(t, pool); got.State != "returned" || got.Cost != 10_540 {
		t.Fatalf("request = %+v", got)
	}
	free(2)

	// The browser goes away while the AI is working.
	ctx, leave := context.WithCancel(t.Context())
	defer leave()
	stub.next(func(_ http.ResponseWriter, r *http.Request) {
		_, _ = io.Copy(io.Discard, r.Body)
		leave()
		<-r.Context().Done()
	})
	if _, err := chat(ctx); !errors.Is(err, context.Canceled) {
		t.Fatalf("disconnect = %v", err)
	}
	var got aiRequestRow
	for deadline := time.Now().Add(10 * time.Second); ; time.Sleep(20 * time.Millisecond) {
		if got = lastAIRequest(t, pool); got.State != "held" {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("the credit was never settled")
		}
	}
	// Nobody knows what it cost, so the worst case stays counted.
	if got.State != "returned" || got.Cost < 10_240 || got.Cost > 20_000 {
		t.Fatalf("request after the disconnect = %+v", got)
	}
	free(2)

	stub.next(says("Dear team"))
	if got := c.call(http.MethodPost, aiAPI+"/assist", token, `{"provider":"ezcv","action":"draft_cover_letter","text":"Built APIs"}`, http.StatusOK); got["result"] != "Dear team" || got["provider"] != "ezcv" || got["credit"] != "spent" {
		t.Fatalf("assist = %v", got)
	}
	stub.next(says(`{"aiScore":80,"summary":"Strong."}`))
	if got := c.call(http.MethodPost, aiAPI+"/review", token, `{"provider":"ezcv","content":{}}`, http.StatusOK); got["mode"] != "hybrid" || got["credit"] != "spent" {
		t.Fatalf("review = %v", got)
	}
	free(0)
	calls := stub.calls.Load()
	if got := c.call(http.MethodPost, aiAPI+"/chat", token, chatBody, http.StatusPaymentRequired); got["code"] != "CREDITS_EXHAUSTED" {
		t.Fatalf("no credits = %v", got)
	}
	if stub.calls.Load() != calls {
		t.Fatal("the AI was called without a credit")
	}
}

// With only an OpenAI key both modules use its model.
func TestRouter_EzCVAIOnOpenAI(t *testing.T) {
	t.Setenv("GEMINI_API_KEY", "")
	t.Setenv("OPENAI_API_KEY", "owner-key")
	real := http.DefaultTransport
	defer func() { http.DefaultTransport = real }()
	var model any
	http.DefaultTransport = roundTripper(func(r *http.Request) (*http.Response, error) {
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		model = body["model"]
		if r.URL.String() != "https://api.openai.com/v1/chat/completions" || r.Header.Get("Authorization") != "Bearer owner-key" || body["reasoning_effort"] != nil {
			t.Errorf("call to %s: %v", r.URL, body)
		}
		rec := httptest.NewRecorder()
		says("Dear team")(rec, r)
		return rec.Result(), nil //nolint:bodyclose // the caller closes it
	})
	c, pool := newAPIClient(t)
	token, id := signUp(t, c, "an@example.com")
	confirm(t, pool, id)
	c.call(http.MethodGet, billingAPI+"/credits", token, "", http.StatusOK) // gives the free credits
	c.call(http.MethodPost, aiAPI+"/assist", token, `{"provider":"ezcv","text":"Built APIs"}`, http.StatusOK)
	// 1,000 in at 0.15 USD and 200 out at 0.60 USD per million.
	if got := lastAIRequest(t, pool); model != "gpt-4o-mini" || got != (aiRequestRow{"assist", "spent", "gpt-4o-mini", 1000, 200, 270}) {
		t.Fatalf("model %v, request = %+v", model, got)
	}
}
