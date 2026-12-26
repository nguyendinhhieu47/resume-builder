// Package templates is the catalogue of CV templates for the AI assistant and MCP.
// The frontend draws the templates and is the source of templates.json: run
// frontend/scripts/export-schemas.mjs after changing them.
package templates

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// Template is what an AI needs to choose one.
type Template struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Category string `json:"category"`
	Columns  int    `json:"columns"`
	// AtsSafe: one column in reading order, which applicant tracking systems read well.
	AtsSafe bool `json:"atsSafe"`
}

//go:embed templates.json
var catalogueJSON []byte

var all = mustLoad()

func mustLoad() []Template {
	var list []Template
	if err := json.Unmarshal(catalogueJSON, &list); err != nil {
		panic(fmt.Sprintf("templates.json: %v", err))
	}
	return list
}

// All lists every template, those that suit an ATS first. Do not change the slice.
func All() []Template { return all }

// Check refuses an ID that no template has: the editor would silently draw the
// default one instead. An empty ID means "not given" and passes.
func Check(id string) error {
	id = strings.TrimSpace(id)
	if id == "" {
		return nil
	}
	for _, t := range all {
		if t.ID == id {
			return nil
		}
	}
	return errs.Validation("UNKNOWN_TEMPLATE", fmt.Sprintf("There is no template %q. Call list_templates for the valid IDs.", id))
}
