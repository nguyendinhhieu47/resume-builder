package httpdelivery

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/infra"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
)

type outgoing struct {
	url, body string
	header    http.Header
}

type recorder struct{ sent []outgoing }

func (r *recorder) RoundTrip(req *http.Request) (*http.Response, error) {
	raw, _ := io.ReadAll(req.Body)
	r.sent = append(r.sent, outgoing{req.URL.String(), string(raw), req.Header})
	rec := httptest.NewRecorder()
	_, _ = rec.WriteString(`{"choices":[{"message":{"content":"{\"aiScore\":1,\"summary\":\"s\"}"}}],"candidates":[{"content":{"parts":[{"text":"ok"}]}}]}`)
	return rec.Result(), nil
}

func (r *recorder) all() string {
	var b strings.Builder
	for _, s := range r.sent {
		b.WriteString(s.url + s.body)
		_ = s.header.Write(&b)
	}
	return b.String()
}

// Everything that leaves the server, through the real gateway: whatever the
// browser asks for, the owner's key goes only to the owner's model.
func TestOwnerKey_OnlyForEzCV(t *testing.T) {
	ezcv, err := app.NewEzCVAI("owner-gemini", "owner-openai", "gemini-3.5-flash-lite", domain.Price{Input: 300_000, Output: 2_500_000})
	if err != nil {
		t.Fatal(err)
	}
	send := func(provider, key, baseURL string) *recorder {
		t.Helper()
		out := &recorder{}
		client := &http.Client{Transport: out}
		h := NewHandler(app.NewService(infra.NewHTTPCompletionGateway(client, client), app.ProviderDefaults{
			EzCV: ezcv, OllamaBaseURL: "http://ollama:11434/v1",
		}).WithCredits(&stubGuard{}))
		body := `{"provider":"` + provider + `","apiKey":"` + key + `","model":"client-model","baseUrl":"` + baseURL + `",
			"text":"Built APIs","content":{},"messages":[{"role":"user","content":"hi"}]}`
		for _, handle := range []http.HandlerFunc{h.Chat, h.Assist, h.Review} {
			ctx := middleware.WithUserID(t.Context(), uuid.New())
			handle(httptest.NewRecorder(), httptest.NewRequestWithContext(ctx, http.MethodPost, "/", strings.NewReader(body)))
		}
		return out
	}

	const google = "https://generativelanguage.googleapis.com/v1beta/openai"
	for _, baseURL := range []string{"", google, "https://api.openai.com/v1", "https://8.8.8.8/v1", "http://ollama:11434/v1"} {
		for _, key := range []string{"", "client-key"} {
			for provider, calls := range map[string]int{"": 0, "builtin": 0, "openai": 3, "gemini": 3, "ollama": 3} {
				out := send(provider, key, baseURL)
				if strings.Contains(out.all(), "owner") {
					t.Errorf("%q at %q sent the owner's key", provider, baseURL)
				}
				if key == "" && provider != "ollama" {
					calls = 0
				}
				if len(out.sent) != calls {
					t.Errorf("%q at %q with key %q: %d calls, want %d", provider, baseURL, key, len(out.sent), calls)
				}
			}

			out := send("ezcv", key, baseURL)
			if len(out.sent) != 3 || strings.Contains(out.all(), "client-") {
				t.Errorf("ezcv: %d calls, want 3 without anything of the client's", len(out.sent))
			}
			for _, call := range out.sent {
				if call.url != google+"/chat/completions" || call.header.Get("Authorization") != "Bearer owner-gemini" ||
					!strings.Contains(call.body, `"model":"gemini-3.5-flash-lite"`) || !strings.Contains(call.body, `"max_tokens":4096`) ||
					!strings.Contains(call.body, `"reasoning_effort":"minimal"`) {
					t.Errorf("ezcv sent %+v", call)
				}
			}
		}
	}
}

type slowGateway struct{ domain.CompletionGateway }

func (slowGateway) CompleteOpenAICompatible(context.Context, domain.PromptRequest) (string, domain.TokenUsage, error) {
	time.Sleep(300 * time.Millisecond)
	return "Dear team", domain.TokenUsage{}, nil
}

// The server gives up writing after 35 s, the AI may take longer. The answer
// must still arrive, since it is paid for.
func TestAssist_OutlastsTheServersWriteTimeout(t *testing.T) {
	ezcv, err := app.NewEzCVAI("owner-gemini", "", "gemini-3.5-flash-lite", domain.Price{Input: 300_000, Output: 2_500_000})
	if err != nil {
		t.Fatal(err)
	}
	h := NewHandler(app.NewService(slowGateway{}, app.ProviderDefaults{EzCV: ezcv}).WithCredits(&stubGuard{}))
	srv := httptest.NewUnstartedServer(http.HandlerFunc(h.Assist))
	srv.Config.WriteTimeout = 100 * time.Millisecond
	srv.Start()
	defer srv.Close()
	req, _ := http.NewRequestWithContext(t.Context(), http.MethodPost, srv.URL, strings.NewReader(`{"provider":"ezcv","text":"x"}`))
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	if raw, _ := io.ReadAll(resp.Body); !strings.Contains(string(raw), `"result":"Dear team","provider":"ezcv","credit":"spent"`) {
		t.Errorf("body = %s", raw)
	}
}
