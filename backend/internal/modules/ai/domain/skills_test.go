package domain

import (
	"slices"
	"testing"
)

func TestATSKeywords_AreWholeWords(t *testing.T) {
	const jd = "We need a Go developer with Java and REST experience on PostgreSQL."
	all := []string{"go", "postgresql", "rest api", "java"}
	for name, tc := range map[string]struct {
		cv      map[string]any
		matched []string
	}{
		"parts of other words": {map[string]any{
			"personalInfo": map[string]any{"summary": "Good at JavaScript, interested in the forest"},
			"interests":    []any{map[string]any{"id": "go", "name": "Mangoes"}},
		}, nil},
		"other spellings": {map[string]any{
			"skills": []any{map[string]any{"name": "golang", "keywords": []any{"Java17", "RESTful services", "postgres"}}},
		}, all},
		"in small letters":  {map[string]any{"skills": []any{map[string]any{"name": "go, java 21, rest, postgresql 16"}}}, all},
		"between CJK text":  {map[string]any{"personalInfo": map[string]any{"summary": "使用Go和Java开发"}}, []string{"go", "java"}},
		"in a hidden entry": {map[string]any{"projects": []any{map[string]any{"hidden": true, "name": "Java tool"}}}, nil},
	} {
		got := EvaluateATSHeuristic(tc.cv, jd)
		if !slices.Equal(got.MatchedKeywords, tc.matched) && len(got.MatchedKeywords)+len(tc.matched) > 0 {
			t.Errorf("%s: matched %v, want %v", name, got.MatchedKeywords, tc.matched)
		}
		if len(got.MatchedKeywords)+len(got.MissingKeywords) != len(all) {
			t.Errorf("%s: %v and %v are not the 4 of the post", name, got.MatchedKeywords, got.MissingKeywords)
		}
	}
}

func TestATSKeywords_OrdinaryWordsInAPost(t *testing.T) {
	for _, jd := range []string{
		"You are good at your job, ready to go, and the rest will follow.",
		"Own our Go-to-market plan. Go to customers. JavaScript a plus.",
	} {
		got := EvaluateATSHeuristic(map[string]any{}, jd)
		if len(got.MissingKeywords) != 0 {
			t.Errorf("%q asks for %v", jd, got.MissingKeywords)
		}
	}
}
