package infra

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
)

func TestCompleteGemini_KeyInHeaderNotURL(t *testing.T) {
	var gotQuery, gotHeader, gotPath string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotQuery = r.URL.RawQuery
		gotHeader = r.Header.Get("x-goog-api-key")
		gotPath = r.URL.Path
		_, _ = w.Write([]byte(`{"candidates":[{"content":{"parts":[{"text":"hi"}]}}]}`))
	}))
	defer srv.Close()

	g := NewHTTPCompletionGateway(http.DefaultClient, http.DefaultClient)
	g.geminiBaseURL = srv.URL

	out, _, err := g.CompleteGemini(context.Background(), domain.PromptRequest{APIKey: "k", Model: "gemini-3.5-flash-lite", Prompt: "prompt"})
	if err != nil || out != "hi" {
		t.Fatalf("out=%q err=%v", out, err)
	}
	if strings.Contains(gotQuery, "key=") {
		t.Fatalf("api key leaked into URL query: %q", gotQuery)
	}
	if gotHeader != "k" {
		t.Fatalf("x-goog-api-key = %q, want k", gotHeader)
	}
	if gotPath != "/v1beta/models/gemini-3.5-flash-lite:generateContent" {
		t.Fatalf("unexpected path %q", gotPath)
	}
}
