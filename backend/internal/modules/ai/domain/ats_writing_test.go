package domain

import "testing"

func atsContent(bullet string) map[string]any {
	return map[string]any{
		"personalInfo": map[string]any{"fullName": "A", "email": "a@example.com", "summary": "Engineer"},
		"experience": []any{
			map[string]any{"id": "e1", "highlights": []any{bullet}},
		},
	}
}

func TestEvaluateATSHeuristic_WritingFindingsDoNotChangeScore(t *testing.T) {
	clean := EvaluateATSHeuristic(atsContent("Led team of 5"), "")
	wordy := EvaluateATSHeuristic(atsContent("Led team of 5, năng động"), "")
	if clean.Score != wordy.Score {
		t.Fatalf("score changed by wording: %d vs %d", clean.Score, wordy.Score)
	}
	if len(clean.WritingFindings) != 0 {
		t.Fatalf("clean content has findings: %+v", clean.WritingFindings)
	}
	if len(wordy.WritingFindings) != 1 || wordy.WritingFindings[0].Code != "buzzword" {
		t.Fatalf("wordy findings = %+v", wordy.WritingFindings)
	}
}
