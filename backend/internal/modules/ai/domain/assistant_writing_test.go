package domain

import (
	"regexp"
	"strings"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/writingrules"
)

// A number with % or x that is not inside a [placeholder] is an invented metric.
var inventedMetric = regexp.MustCompile(`(^|[^\[\d.])\d+(\.\d+)?\s?(%|x\b)`)

func TestBuildPrompt_IncludesBriefRules(t *testing.T) {
	for _, action := range []string{"draft_cover_letter", "tailor_summary", "rewrite_bullet", ""} {
		if p := BuildPrompt(AssistSpec{Action: action, Text: "Built APIs"}); !strings.Contains(p, "R1") {
			t.Errorf("action %q: prompt lacks the writing rules", action)
		}
	}
}

func TestSynthesizeHeuristic_IsHonestAndClean(t *testing.T) {
	jd := "Go, Kubernetes, PostgreSQL"
	for _, tc := range []struct{ action, field string }{
		{"rewrite_bullet", "bullet"}, {"tailor_summary", "summary"}, {"", "bullet"},
	} {
		for _, text := range []string{"", "built payment APIs"} {
			s := SynthesizeHeuristic(AssistSpec{Action: tc.action, Text: text, JobDescription: jd, RoleTitle: "Backend Engineer"})
			for _, v := range append([]string{s.Result}, s.Variants...) {
				for _, f := range writingrules.LintText(v, tc.field) {
					if f.Severity == "warning" || f.Code == "aiCliche" {
						t.Errorf("action %q: %s %q in %q", tc.action, f.Code, f.Phrase, v)
					}
				}
				if m := inventedMetric.FindString(v); m != "" {
					t.Errorf("action %q: invented metric %q in %q", tc.action, m, v)
				}
			}
		}
	}
	letter := SynthesizeHeuristic(AssistSpec{Action: "draft_cover_letter", Text: "built payment APIs", JobDescription: jd})
	for _, f := range writingrules.LintText(letter.Result, "summary") {
		if f.Code == "buzzword" || f.Code == "aiCliche" {
			t.Errorf("cover letter: %s %q", f.Code, f.Phrase)
		}
	}
}
