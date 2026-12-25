package app

import (
	"bytes"
	"log/slog"
	"strings"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/config"
)

// The texts of the site say that the CV goes to Google's Gemini.
func TestNewRouter_WarnsWhenEzCVAIDoesNotRunOnGemini(t *testing.T) {
	for _, tc := range []struct {
		name, gemini, openAI string
		want                 int
	}{
		{"only OpenAI", "", "owner-key", 1},
		{"Gemini", "owner-key", "", 0},
		{"both, so Gemini", "owner-key", "owner-key", 0},
		{"no AI", "", "", 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			cfg, err := config.Load()
			if err != nil {
				t.Fatal(err)
			}
			cfg.GeminiAPIKey, cfg.OpenAIAPIKey = tc.gemini, tc.openAI
			var logs bytes.Buffer
			newRouter(cfg, slog.New(slog.NewTextHandler(&logs, nil)), nil)
			if got := strings.Count(logs.String(), "runs on OpenAI"); got != tc.want {
				t.Errorf("%d warnings, want %d: %s", got, tc.want, logs.String())
			}
			if strings.Contains(logs.String(), "owner-key") {
				t.Error("the log holds the key")
			}
		})
	}
}
