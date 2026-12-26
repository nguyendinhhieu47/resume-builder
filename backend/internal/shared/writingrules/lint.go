package writingrules

import (
	"fmt"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

// Matching semantics must stay identical to frontend/src/lib/writing-rules/lint.ts;
// testdata/lint-cases.json is run by both test suites.

var phraseKinds = []string{"buzzword", "aiCliche", "firstPerson"}

var placeholderRe = sync.OnceValue(func() *regexp.Regexp {
	return regexp.MustCompile(fmt.Sprintf(`\[[^\[\]\n]{1,%d}\]`, data().Thresholds.PlaceholderMaxChars))
})

type span struct {
	code       string
	start, end int
}

// isWordRune matches JS /[\p{L}\p{N}\p{M}]/u.
func isWordRune(r rune) bool { return unicode.IsLetter(r) || unicode.IsNumber(r) || unicode.IsMark(r) }

// isSpace is JS \s plus U+0085: unicode.IsSpace already has U+0085; JS \s adds U+FEFF.
func isSpace(r rune) bool { return unicode.IsSpace(r) || r == '\uFEFF' }

func isOpenerStrip(r rune) bool {
	return isSpace(r) || strings.ContainsRune("•-–—*·", r)
}

// lowerRune matches lint.ts lowerCodePoints: a rune whose JS lowercase is several code points
// (only U+0130 İ) stays as it is.
func lowerRune(r rune) rune {
	if r == '\u0130' {
		return r
	}
	return unicode.ToLower(r)
}

func phrasesOf(kind string) [][]rune {
	lex := data().Lexicon[kind]
	out := make([][]rune, 0, len(lex["vi"])+len(lex["en"]))
	for _, lang := range []string{"vi", "en"} {
		for _, p := range lex[lang] {
			out = append(out, []rune(norm.NFC.String(p)))
		}
	}
	return out
}

func matchesAt(lower []rune, at int, phrase []rune) bool {
	if at < 0 || at+len(phrase) > len(lower) {
		return false
	}
	for k, r := range phrase {
		if lower[at+k] != r {
			return false
		}
	}
	return true
}

func dropOverlaps(spans []span) []span {
	byLen := append([]span(nil), spans...)
	sort.SliceStable(byLen, func(i, j int) bool {
		li, lj := byLen[i].end-byLen[i].start, byLen[j].end-byLen[j].start
		if li != lj {
			return li > lj
		}
		return byLen[i].start < byLen[j].start
	})
	kept := make([]span, 0, len(byLen))
	for _, s := range byLen {
		overlap := false
		for _, k := range kept {
			if k.code == s.code && s.start < k.end && k.start < s.end {
				overlap = true
				break
			}
		}
		if !overlap {
			kept = append(kept, s)
		}
	}
	sort.SliceStable(kept, func(i, j int) bool { return kept[i].start < kept[j].start })
	return kept
}

// LintText finds writing-rule breaks in one text field ("bullet", "summary",
// "projectDescription", "educationBullet"). Unknown fields yield nothing.
func LintText(text, field string) []Finding {
	if strings.TrimSpace(text) == "" {
		return nil
	}
	d := data()
	codes := map[string]bool{}
	for _, c := range d.FieldCodes[field] {
		codes[c] = true
	}
	if len(codes) == 0 {
		return nil
	}

	nfc := norm.NFC.String(text)
	runes := []rune(nfc)
	lower := make([]rune, len(runes))
	for i, r := range runes {
		lower[i] = lowerRune(r)
	}
	isBoundary := func(i int) bool { return i < 0 || i >= len(lower) || !isWordRune(lower[i]) }

	var spans []span
	for _, kind := range phraseKinds {
		if !codes[kind] {
			continue
		}
		for _, p := range phrasesOf(kind) {
			for i := 0; i+len(p) <= len(lower); i++ {
				if matchesAt(lower, i, p) && isBoundary(i-1) && isBoundary(i+len(p)) {
					spans = append(spans, span{kind, i, i + len(p)})
				}
			}
		}
	}
	if codes["weakOpener"] {
		start := 0
		for start < len(lower) && isOpenerStrip(lower[start]) {
			start++
		}
		for _, p := range phrasesOf("weakOpener") {
			if matchesAt(lower, start, p) && isBoundary(start+len(p)) {
				spans = append(spans, span{"weakOpener", start, start + len(p)})
			}
		}
	}

	var findings []Finding
	for _, s := range dropOverlaps(spans) {
		findings = append(findings, Finding{Code: s.code, Severity: d.Severity[s.code], Phrase: string(runes[s.start:s.end])})
	}
	if codes["placeholder"] {
		for _, m := range placeholderRe().FindAllString(nfc, -1) {
			findings = append(findings, Finding{Code: "placeholder", Severity: d.Severity["placeholder"], Phrase: m})
		}
	}
	if codes["tooLong"] {
		if n := len(strings.FieldsFunc(nfc, isSpace)); n > d.Thresholds.TooLongWords {
			findings = append(findings, Finding{Code: "tooLong", Severity: d.Severity["tooLong"], Phrase: strconv.Itoa(n)})
		}
	}

	seen := map[string]bool{}
	out := findings[:0]
	for _, f := range findings {
		key := f.Code + "\x00" + strings.ToLower(f.Phrase)
		if !seen[key] {
			seen[key] = true
			out = append(out, f)
		}
	}
	return out
}

type fieldText struct {
	text, field, path, itemID string
}

var bulletSections = []struct{ key, field string }{
	{"experience", "bullet"},
	{"projects", "bullet"},
	{"volunteer", "bullet"},
	{"education", "educationBullet"},
}

func asMap(v any) map[string]any {
	m, _ := v.(map[string]any)
	return m
}

// collectFields lists every linted text field with its location, skipping malformed values.
func collectFields(content map[string]any) []fieldText {
	var out []fieldText
	if s, ok := asMap(content["personalInfo"])["summary"].(string); ok {
		out = append(out, fieldText{s, "summary", "personalInfo.summary", ""})
	}
	for _, sec := range bulletSections {
		list, _ := content[sec.key].([]any)
		for i, raw := range list {
			entry := asMap(raw)
			if entry == nil {
				continue
			}
			itemID, _ := entry["id"].(string)
			if sec.key == "projects" {
				if desc, ok := entry["description"].(string); ok {
					out = append(out, fieldText{desc, "projectDescription", fmt.Sprintf("projects[%d].description", i), itemID})
				}
			}
			highlights, _ := entry["highlights"].([]any)
			for j, h := range highlights {
				if s, ok := h.(string); ok {
					out = append(out, fieldText{s, sec.field, fmt.Sprintf("%s[%d].highlights[%d]", sec.key, i, j), itemID})
				}
			}
		}
	}
	return out
}

func lintFields(fields []fieldText, keep func(fieldText) bool) []Finding {
	var out []Finding
	for _, ft := range fields {
		if keep != nil && !keep(ft) {
			continue
		}
		for _, f := range LintText(ft.text, ft.field) {
			f.Path, f.ItemID = ft.path, ft.itemID
			out = append(out, f)
		}
	}
	return out
}

// LintContent lints every in-scope field of a resume content object.
func LintContent(content map[string]any) []Finding {
	return lintFields(collectFields(content), nil)
}

// LintChanges lints only text that is new or changed between before and after, so a writer is
// never pointed at text it did not touch. Bullets are matched per entry id; "todo" findings
// (placeholders the user fills in) are excluded.
func LintChanges(before, after map[string]any) []Finding {
	previous := map[string]bool{}
	for _, ft := range collectFields(before) {
		previous[changeKey(ft)] = true
	}
	var out []Finding
	for _, f := range lintFields(collectFields(after), func(ft fieldText) bool { return !previous[changeKey(ft)] }) {
		if f.Severity != "todo" {
			out = append(out, f)
		}
	}
	return out
}

// changeKey identifies a text by where it lives and what it says: bullets by entry id and text,
// single fields (summary, description) by path or entry id and text.
func changeKey(ft fieldText) string {
	switch ft.field {
	case "summary":
		return "summary\x00" + ft.text
	case "projectDescription":
		return "desc\x00" + ft.itemID + "\x00" + ft.text
	default:
		section := ft.path[:strings.IndexByte(ft.path, '[')]
		return section + "\x00" + ft.itemID + "\x00" + ft.text
	}
}
