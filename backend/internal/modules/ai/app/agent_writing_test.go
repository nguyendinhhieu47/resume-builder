package app

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/writingrules"
)

const writingTestExpID = "11111111-1111-4111-8111-111111111111"

func writingTestContent(highlights ...string) json.RawMessage {
	raw, _ := json.Marshal(map[string]any{
		"personalInfo": map[string]any{"fullName": "Alex Nguyen", "title": "Backend Engineer", "email": "alex@example.com", "summary": "Backend engineer."},
		"experience": []any{map[string]any{
			"id": writingTestExpID, "company": "Acme", "position": "Engineer",
			"startDate": "2022-01", "endDate": "Present", "highlights": highlights,
		}},
		"education": []any{}, "skills": []any{}, "projects": []any{},
	})
	return raw
}

func patchCall(t *testing.T, highlights ...string) domain.ToolCall {
	t.Helper()
	args, _ := json.Marshal(map[string]any{
		"summary": "Add a bullet",
		"patch": map[string]any{"experience": []any{map[string]any{
			"id": writingTestExpID, "company": "Acme", "position": "Engineer",
			"startDate": "2022-01", "endDate": "Present", "highlights": highlights,
		}}},
	})
	return domain.ToolCall{ID: "call-1", Name: "patch_cv_content", Arguments: args}
}

func TestAgentSystemPrompt_IncludesWritingRules(t *testing.T) {
	cases := []struct{ locale, lang string }{{"vi", "vi"}, {"vi-VN", "vi"}, {"en", "en"}, {"", "en"}, {"ja", "en"}}
	for _, tc := range cases {
		st := newAgentSessionState(sampleResumeJSON(), nil, "classic", "")
		prompt := buildAgentSystemPrompt(newChatInput(ChatCommand{Locale: tc.locale}, st))
		if !strings.Contains(prompt, writingrules.PromptBrief(tc.lang)) {
			t.Errorf("locale %q: prompt lacks PromptBrief(%q)", tc.locale, tc.lang)
		}
	}
}

func TestPatchCVContent_ReturnsWarningsForChangedTextOnly(t *testing.T) {
	st := newAgentSessionState(writingTestContent("Năng động"), nil, "classic", "")
	out, prop := st.executeTool(patchCall(t, "Năng động", "Passionate builder"))
	if prop == nil {
		t.Fatalf("proposal not created: %s", out)
	}
	var res struct {
		Status          string                 `json:"status"`
		WritingWarnings []writingrules.Finding `json:"writingWarnings"`
		WritingNote     string                 `json:"writingNote"`
	}
	if err := json.Unmarshal([]byte(out), &res); err != nil {
		t.Fatalf("result is not JSON: %v: %s", err, out)
	}
	if res.Status != "proposed_ok" {
		t.Fatalf("status = %q", res.Status)
	}
	if len(res.WritingWarnings) != 1 || strings.ToLower(res.WritingWarnings[0].Phrase) != "passionate" {
		t.Fatalf("warnings = %+v", res.WritingWarnings)
	}
	if res.WritingNote != "Fix these in text you wrote with another patch_cv_content call. Leave [placeholders] for the user." {
		t.Fatalf("note = %q", res.WritingNote)
	}
}

func TestPatchCVContent_NoWarningsKeyWhenClean(t *testing.T) {
	st := newAgentSessionState(writingTestContent("Built REST APIs in Go"), nil, "classic", "")
	out, prop := st.executeTool(patchCall(t, "Built REST APIs in Go", "Cut API latency by [X%] with query caching"))
	if prop == nil {
		t.Fatalf("proposal not created: %s", out)
	}
	if strings.Contains(out, "writingWarnings") || strings.Contains(out, "writingNote") {
		t.Fatalf("clean patch carries writing keys: %s", out)
	}
}

func TestReviewSystemPrompt_IncludesBriefRules(t *testing.T) {
	if p := buildReviewSystemPrompt("vi"); !strings.Contains(p, writingrules.PromptBrief("vi")) {
		t.Error("vi review prompt lacks PromptBrief(vi)")
	}
	if p := buildReviewSystemPrompt("en"); !strings.Contains(p, writingrules.PromptBrief("en")) {
		t.Error("en review prompt lacks PromptBrief(en)")
	}
}
