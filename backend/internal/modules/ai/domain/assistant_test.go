package domain

import (
	"regexp"
	"slices"
	"strings"
	"testing"
)

var digits = regexp.MustCompile(`\d+`)

// A template knows nothing about the person: every figure in it must come from
// what they wrote, and every result is a blank to fill in.
func TestSynthesizeHeuristic_InventsNothing(t *testing.T) {
	for _, action := range []string{"improve_bullet", "tailor_summary", "draft_cover_letter"} {
		for _, spec := range []AssistSpec{
			{},
			{Text: "- Built REST APIs for 12 teams."},
			{
				Text: "Built REST APIs for 12 teams", JobDescription: "Senior Go and Kubernetes engineer, 5 years",
				RoleTitle: "Backend Engineer", Company: "Studio 54", CandidateName: "An Nguyen",
			},
		} {
			spec.Action = action
			given := digits.FindAllString(strings.Join([]string{spec.Text, spec.JobDescription, spec.RoleTitle, spec.Company}, " "), -1)
			got := SynthesizeHeuristic(spec)
			if len(got.Variants) == 0 || got.Result != got.Variants[0] {
				t.Fatalf("%s: result %q is not the first of %q", action, got.Result, got.Variants)
			}
			for _, text := range got.Variants {
				for _, number := range digits.FindAllString(text, -1) {
					if !slices.Contains(given, number) {
						t.Errorf("%s: made up %q in %q", action, number, text)
					}
				}
				if !strings.Contains(text, "X%]") && !strings.Contains(text, "[N ") {
					t.Errorf("%s: no blank for the result in %q", action, text)
				}
				lower := strings.ToLower(text)
				for _, claim := range []string{"proven", "results-driven", "measurable", "reliab", "resilient", "scalable", "latency", "throughput", "velocity", "high-impact", "i consistently"} {
					if strings.Contains(lower, claim) {
						t.Errorf("%s: claims %q in %q", action, claim, text)
					}
				}
				if spec.Text != "" && !strings.Contains(text, "Built REST APIs for 12 teams") {
					t.Errorf("%s: lost what the person wrote: %q", action, text)
				}
			}
		}
	}
}

// Skills from the job description are not the person's until they say so.
func TestSynthesizeHeuristic_JobSkillsAreBlanks(t *testing.T) {
	for _, action := range []string{"improve_bullet", "tailor_summary", "draft_cover_letter"} {
		got := SynthesizeHeuristic(AssistSpec{Action: action, Text: "Built APIs", JobDescription: "Kubernetes and Kafka"})
		all := strings.Join(got.Variants, "\n")
		if !strings.Contains(all, "[Kubernetes, Kafka") {
			t.Errorf("%s: job skills are not marked as a blank: %q", action, all)
		}
	}
}

func TestBuildPrompt_ForbidsInventing(t *testing.T) {
	for _, action := range []string{"improve_bullet", "tailor_summary", "draft_cover_letter"} {
		got := BuildPrompt(AssistSpec{Action: action, Text: "Built 100% of the APIs", JobDescription: "Go"})
		if !strings.Contains(got, "Never fabricate") || !strings.Contains(got, "[X%]") || !strings.Contains(got, "Built 100% of the APIs") ||
			strings.Contains(got, "metric-driven") || strings.Contains(got, "%!") {
			t.Errorf("%s: prompt = %s", action, got)
		}
	}
}
