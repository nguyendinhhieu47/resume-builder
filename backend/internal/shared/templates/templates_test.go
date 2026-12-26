package templates

import "testing"

func TestCatalogue(t *testing.T) {
	seen := map[string]bool{}
	for i, tpl := range All() {
		if tpl.ID == "" || tpl.Name == "" || tpl.Category == "" || tpl.Columns < 1 || seen[tpl.ID] {
			t.Errorf("row %d: %+v", i, tpl)
		}
		seen[tpl.ID] = true
	}
	if len(seen) != 28 || All()[0].ID != "harvard-ats-clean" {
		t.Errorf("%d templates, first %q", len(seen), All()[0].ID)
	}
	for id, ok := range map[string]bool{"": true, " tech-minimal ": true, "photo-sage": true, "made-up": false, "swiss-grid": false} {
		if (Check(id) == nil) != ok {
			t.Errorf("Check(%q) = %v", id, Check(id))
		}
	}
}
