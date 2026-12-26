package domain

import (
	"encoding/json"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func TestMergeDesignPatch(t *testing.T) {
	const stored = `{"fontSize":9.5,"primaryColor":"#111111","sectionOrder":["skills","experience"]}`
	for name, tc := range map[string]struct{ existing, patch, want string }{
		"others stay":           {stored, `{"marginMm":12,"fontSize":10}`, `{"fontSize":10,"marginMm":12,"primaryColor":"#111111","sectionOrder":["skills","experience"]}`},
		"null puts one back":    {stored, `{"fontSize":null}`, `{"primaryColor":"#111111","sectionOrder":["skills","experience"]}`},
		"onto nothing":          {`null`, `{"fontSize":10}`, `{"fontSize":10}`},
		"numbers stay as given": {`{"fontSize":9.50}`, `{"marginMm":12}`, `{"fontSize":9.50,"marginMm":12}`},
	} {
		got, err := MergeDesignPatch(json.RawMessage(tc.existing), json.RawMessage(tc.patch))
		if err != nil || string(got) != tc.want {
			t.Errorf("%s: %s, %v; want %s", name, got, err, tc.want)
		}
	}
	for _, patch := range []string{`null`, `[]`, `"x"`} {
		if _, err := MergeDesignPatch(json.RawMessage(stored), json.RawMessage(patch)); !errs.IsKind(err, errs.KindValidation) {
			t.Errorf("patch %s: %v", patch, err)
		}
	}
}
