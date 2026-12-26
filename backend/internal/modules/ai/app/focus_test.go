package app

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
)

const focusCV = `{"personalInfo":{"fullName":"A B","title":"Engineer","email":"a@b.co","summary":"Backend engineer."},
"experience":[
 {"id":"11111111-1111-4111-8111-111111111111","company":"One","position":"Dev","startDate":"2020","endDate":"","highlights":["Cut costs by 30%","Built the billing service"]},
 {"id":"22222222-2222-4222-8222-222222222222","company":"Two","position":"Dev","startDate":"2018","endDate":"2020","highlights":["Maintained the website","Ran 5 projects"]}],
"education":[],"skills":[],"projects":[]}`

// "Fix with AI" sends a hint about the part and the canvas a whole entry as JSON.
// Neither may end up in the CV as if the person had written it.
func TestBuiltinFocus_RewritesOnlyWhatTheCVSays(t *testing.T) {
	const hint = "Only 40% of your bullets have a number. Add results."
	for name, tc := range map[string]struct {
		focus domain.FocusContext
		// original is the text the suggestion must go on from; empty for no proposal.
		original string
	}{
		"hint about a section":   {domain.FocusContext{Section: "experience", Text: hint}, "Built the billing service"},
		"entry as JSON":          {domain.FocusContext{Section: "experience", ItemID: "22222222-2222-4222-8222-222222222222", Text: `{"company":"Two"}`}, "Maintained the website"},
		"a bullet itself":        {domain.FocusContext{Section: "experience", Text: "Ran 5 projects"}, "Ran 5 projects"},
		"hint about the summary": {domain.FocusContext{Section: "personalInfo", Text: hint}, "Backend engineer"},
		"unknown entry":          {domain.FocusContext{Section: "experience", ItemID: "33333333-3333-4333-8333-333333333333", Text: hint}, ""},
		"nothing to rewrite":     {domain.FocusContext{Section: "skills", Text: hint}, ""},
	} {
		t.Run(name, func(t *testing.T) {
			res, err := NewService(&scriptedGateway{}, ProviderDefaults{}).Chat(context.Background(), ChatCommand{
				Messages: []domain.ChatMessage{{Role: "user", Content: "Fix this"}},
				Content:  json.RawMessage(focusCV),
				Focus:    &tc.focus,
			}, nil)
			if err != nil {
				t.Fatal(err)
			}
			if strings.Contains(res.Reply, "40%") {
				t.Errorf("the hint is offered as CV text: %s", res.Reply)
			}
			if tc.original == "" {
				if len(res.Proposals) != 0 {
					t.Errorf("proposed %s", res.Proposals[0].Payload)
				}
				return
			}
			if len(res.Proposals) != 1 {
				t.Fatalf("%d proposals", len(res.Proposals))
			}
			payload := string(res.Proposals[0].Payload)
			if strings.Contains(payload, "40%") || !strings.Contains(payload, tc.original) || !strings.Contains(payload, "[") {
				t.Errorf("payload = %s", payload)
			}
			if tc.focus.Section == "experience" {
				// Every other bullet is still there, word for word.
				for _, bullet := range []string{"Cut costs by 30%", "Built the billing service", "Maintained the website", "Ran 5 projects"} {
					if bullet != tc.original && !strings.Contains(payload, `"`+bullet+`"`) {
						t.Errorf("%q is gone: %s", bullet, payload)
					}
				}
			}
		})
	}
}

func TestToolkit_RefusesUnknownTemplates(t *testing.T) {
	st := newAgentSessionState(json.RawMessage(focusCV), nil, "harvard-ats-clean", "")
	out, prop := st.executeTool(domain.ToolCall{Name: "update_cv_design", Arguments: json.RawMessage(`{"summary":"x","templateId":"made-up"}`)})
	if prop != nil || !strings.Contains(out, "list_templates") {
		t.Errorf("made-up template: %s", out)
	}
	// No longer offered: only the CV that has it may keep it.
	retired := domain.ToolCall{Name: "update_cv_design", Arguments: json.RawMessage(`{"summary":"x","templateId":"swiss-grid","designConfig":{"marginMm":12}}`)}
	if _, prop := st.executeTool(retired); prop != nil {
		t.Error("a CV was moved to a template that is no longer offered")
	}
	if out, prop := newAgentSessionState(json.RawMessage(focusCV), nil, "swiss-grid", "").executeTool(retired); prop == nil {
		t.Errorf("a CV lost the template it has: %s", out)
	}
	if out, prop := st.executeTool(domain.ToolCall{Name: "update_cv_design", Arguments: json.RawMessage(`{"summary":"x","templateId":"photo-sage"}`)}); prop == nil {
		t.Errorf("a template of the gallery: %s", out)
	}
}
