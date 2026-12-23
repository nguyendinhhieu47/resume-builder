// Package writingrules is EzCV's CV writing standard: the rules sent to AI writers and a
// deterministic lint for CV text. Its data is exported from frontend/src/lib/writing-rules by
// frontend/scripts/export-schemas.mjs; never edit writing-rules.json by hand.
package writingrules

import (
	_ "embed"
	"encoding/json"
	"sync"
)

//go:embed writing-rules.json
var rawRules []byte

// Finding is one writing-rule break in a CV text field.
type Finding struct {
	Code     string `json:"code"`
	Severity string `json:"severity"`
	Phrase   string `json:"phrase"`
	Path     string `json:"path,omitempty"`
	ItemID   string `json:"itemId,omitempty"`
}

type prompts struct {
	Brief string `json:"brief"`
	Full  string `json:"full"`
}

type rulesData struct {
	Thresholds struct {
		TooLongWords        int `json:"tooLongWords"`
		PlaceholderMaxChars int `json:"placeholderMaxChars"`
	} `json:"thresholds"`
	Severity   map[string]string              `json:"severity"`
	FieldCodes map[string][]string            `json:"fieldCodes"`
	Lexicon    map[string]map[string][]string `json:"lexicon"`
	Prompts    map[string]prompts             `json:"prompts"`
}

var data = sync.OnceValue(func() rulesData {
	var d rulesData
	if err := json.Unmarshal(rawRules, &d); err != nil {
		panic("writingrules: embedded writing-rules.json is invalid: " + err.Error())
	}
	return d
})

func promptsFor(lang string) prompts {
	if p, ok := data().Prompts[lang]; ok {
		return p
	}
	return data().Prompts["en"]
}

// PromptBrief is the short rules text for system prompts and MCP server instructions.
// Unknown languages fall back to English.
func PromptBrief(lang string) string { return promptsFor(lang).Brief }

// PromptFull is every rule in full plus the phrase lists and examples.
func PromptFull(lang string) string { return promptsFor(lang).Full }

// Lexicon returns the phrase lists by kind ("buzzword", "weakOpener", ...) and language ("vi", "en").
func Lexicon() map[string]map[string][]string { return data().Lexicon }
