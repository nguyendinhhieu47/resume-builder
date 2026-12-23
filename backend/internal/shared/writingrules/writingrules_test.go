package writingrules

import (
	"encoding/json"
	"os"
	"sort"
	"strings"
	"testing"
)

type pair struct{ Code, Phrase string }

func sorted(ps []pair) []pair {
	sort.Slice(ps, func(i, j int) bool {
		if ps[i].Code != ps[j].Code {
			return ps[i].Code < ps[j].Code
		}
		return ps[i].Phrase < ps[j].Phrase
	})
	return ps
}

func TestLintText_SharedFixtures(t *testing.T) {
	raw, err := os.ReadFile("testdata/lint-cases.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Name     string `json:"name"`
		Field    string `json:"field"`
		Text     string `json:"text"`
		Expected []struct {
			Code   string `json:"code"`
			Phrase string `json:"phrase"`
		} `json:"expected"`
	}
	if err := json.Unmarshal(raw, &cases); err != nil {
		t.Fatal(err)
	}
	if len(cases) < 18 {
		t.Fatalf("expected at least 18 shared cases, got %d", len(cases))
	}
	severity := data().Severity
	for _, c := range cases {
		t.Run(c.Name, func(t *testing.T) {
			got := []pair{}
			for _, f := range LintText(c.Text, c.Field) {
				got = append(got, pair{f.Code, f.Phrase})
				if f.Severity != severity[f.Code] {
					t.Errorf("severity of %s = %q, want %q", f.Code, f.Severity, severity[f.Code])
				}
			}
			want := []pair{}
			for _, e := range c.Expected {
				want = append(want, pair{e.Code, e.Phrase})
			}
			g, w := sorted(got), sorted(want)
			if len(g) != len(w) {
				t.Fatalf("got %v, want %v", g, w)
			}
			for i := range g {
				if g[i] != w[i] {
					t.Fatalf("got %v, want %v", g, w)
				}
			}
		})
	}
}

func decode(t *testing.T, s string) map[string]any {
	t.Helper()
	var m map[string]any
	if err := json.Unmarshal([]byte(s), &m); err != nil {
		t.Fatal(err)
	}
	return m
}

func TestLintContent_PathsMatchTypeScript(t *testing.T) {
	content := decode(t, `{
		"personalInfo": {"summary": "I am passionate"},
		"experience": [
			{"id": "e1", "highlights": ["Led a team of 5"]},
			{"id": "e2", "highlights": ["Năng động"]}
		]
	}`)
	var exp *Finding
	summaryCodes := []string{}
	for _, f := range LintContent(content) {
		f := f
		if f.Path == "experience[1].highlights[0]" {
			exp = &f
		}
		if f.Path == "personalInfo.summary" {
			if f.ItemID != "" {
				t.Fatalf("summary finding has item id %q", f.ItemID)
			}
			summaryCodes = append(summaryCodes, f.Code)
		}
	}
	if exp == nil || exp.Code != "buzzword" || exp.ItemID != "e2" {
		t.Fatalf("experience finding = %+v", exp)
	}
	sort.Strings(summaryCodes)
	if strings.Join(summaryCodes, ",") != "buzzword,firstPerson" {
		t.Fatalf("summary codes = %v", summaryCodes)
	}
}

func TestLintContent_TolerantOfMalformedContent(t *testing.T) {
	malformed := decode(t, `{"experience": [{"highlights": [42, null, {"a": 1}]}, null, 3, {"highlights": "x"}], "personalInfo": null, "projects": "x"}`)
	if got := LintContent(malformed); len(got) != 0 {
		t.Fatalf("malformed content gave %v", got)
	}
	if got := LintContent(nil); len(got) != 0 {
		t.Fatalf("nil content gave %v", got)
	}
}

func TestLintChanges_OnlyChangedText(t *testing.T) {
	before := decode(t, `{
		"personalInfo": {"summary": "Engineer"},
		"experience": [{"id": "e1", "highlights": ["Năng động 1", "Led team"]}]
	}`)
	after := decode(t, `{
		"personalInfo": {"summary": "Engineer"},
		"experience": [
			{"id": "e1", "highlights": ["Năng động 1", "Passionate builder"]},
			{"id": "e2", "highlights": ["Hard-working", "Cut cost by [X%]"]}
		]
	}`)
	got := LintChanges(before, after)
	phrases := []string{}
	for _, f := range got {
		phrases = append(phrases, f.ItemID+":"+f.Phrase)
		if f.Severity == "todo" {
			t.Fatalf("todo finding returned: %+v", f)
		}
	}
	sort.Strings(phrases)
	if strings.Join(phrases, "|") != "e1:Passionate|e2:Hard-working" {
		t.Fatalf("changed findings = %v", phrases)
	}

	after2 := decode(t, `{"personalInfo": {"summary": "I am a passionate engineer"}, "experience": [{"id": "e1", "highlights": ["Năng động 1", "Led team"]}]}`)
	codes := []string{}
	for _, f := range LintChanges(before, after2) {
		codes = append(codes, f.Path+":"+f.Code)
	}
	sort.Strings(codes)
	if strings.Join(codes, "|") != "personalInfo.summary:buzzword|personalInfo.summary:firstPerson" {
		t.Fatalf("summary change findings = %v", codes)
	}
}

func TestPrompts(t *testing.T) {
	if !strings.Contains(PromptBrief("vi"), "R1") {
		t.Fatal("vi brief lacks R1")
	}
	if PromptBrief("ja") != PromptBrief("en") {
		t.Fatal("unknown language should fall back to en")
	}
	if !strings.Contains(PromptFull("en"), "spearheaded") {
		t.Fatal("full prompt lacks the lexicon")
	}
	if len(Lexicon()["buzzword"]["vi"]) == 0 {
		t.Fatal("lexicon not loaded")
	}
}
