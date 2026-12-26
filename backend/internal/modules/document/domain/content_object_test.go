package domain

import (
	"encoding/json"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// Rows written before null was refused still hold it.
func TestMergeContentPatch_OntoStoredNull(t *testing.T) {
	got, err := MergeContentPatch(json.RawMessage(`null`), json.RawMessage(`{"skills":[]}`))
	if err != nil || string(got) != `{"skills":[]}` {
		t.Fatalf("merge = %s, %v", got, err)
	}
}

func TestContentAndDesign_AreAlwaysObjects(t *testing.T) {
	for _, absent := range []string{``, `null`, ` null `} {
		doc, err := NewDocument(NewDocumentParams{Content: json.RawMessage(absent), DesignConfig: json.RawMessage(absent)})
		if err != nil || string(doc.Content) != `{}` || string(doc.DesignConfig) != `{}` {
			t.Errorf("new with %q = %s / %s, %v", absent, doc.Content, doc.DesignConfig, err)
		}
		doc.Content = json.RawMessage(`{"a":1}`)
		if err := doc.ApplyPatch(DocumentPatch{Content: json.RawMessage(absent)}); err != nil || string(doc.Content) != `{"a":1}` {
			t.Errorf("patch with %q = %s, %v; want no change", absent, doc.Content, err)
		}
	}
	for _, bad := range []string{`[]`, `"x"`, `3`, `true`} {
		raw := json.RawMessage(bad)
		for name, p := range map[string]NewDocumentParams{"content": {Content: raw}, "design": {DesignConfig: raw}} {
			if _, err := NewDocument(p); !errs.IsKind(err, errs.KindValidation) {
				t.Errorf("new with %s %s: %v", name, bad, err)
			}
		}
		for name, p := range map[string]DocumentPatch{"content": {Content: raw}, "design": {DesignConfig: raw}} {
			var doc Document
			if err := doc.ApplyPatch(p); !errs.IsKind(err, errs.KindValidation) {
				t.Errorf("patch with %s %s: %v", name, bad, err)
			}
		}
	}

	// What leaves a stored null row is an object again.
	old := Document{Content: json.RawMessage(`null`), DesignConfig: json.RawMessage(`null`)}
	if c, s := old.CloneForDuplicate(), NewSnapshot(old, nil); string(c.Content) != `{}` || string(s.DesignConfig) != `{}` {
		t.Errorf("clone %s, snapshot %s", c.Content, s.DesignConfig)
	}
}
