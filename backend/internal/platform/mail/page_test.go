package mail

import (
	"html"
	"os"
	"regexp"
	"strings"
	"testing"
)

func render(t *testing.T, p Page) Message {
	t.Helper()
	m, err := p.Message("from@ezcv.test", "to@ezcv.test", "Subject")
	if err != nil {
		t.Fatal(err)
	}
	return m
}

func fullPage() Page {
	return Page{
		Lang: "en", Title: "Title", Intro: "Intro", Button: "Button", URL: "https://ezcv.test/a#b=c",
		CodeLabel: "Label", Code: "483920", CodeNote: "Note", Facts: []Fact{{"Amount", "10"}, {"Time", "11:00"}},
		Next: "Next", Alert: "Alert", Small: []string{"Small"}, Footer: "Footer",
	}
}

func TestPageHasEveryPartInBothVersions(t *testing.T) {
	m := render(t, fullPage())
	const text = "Intro\n\nhttps://ezcv.test/a#b=c\n\nLabel\n\n483920\n\nNote\n\nAmount: 10\nTime: 11:00\n\nNext\n\nAlert\n\nSmall\n"
	if m.Text != text {
		t.Errorf("text = %q", m.Text)
	}
	rest := m.HTML[strings.Index(m.HTML, "<h1"):]
	for _, part := range []string{"Title", "Intro", `href="https://ezcv.test/a#b=c"`, "Button", "Label", "483920", "Note", "Amount", "10", "Time", "11:00", "Next", "Alert", "Small", "Footer"} {
		i := strings.Index(rest, part)
		if i < 0 {
			t.Fatalf("%q is missing or out of order in %s", part, m.HTML)
		}
		rest = rest[i:]
	}
}

func TestPageLeavesOutEmptyParts(t *testing.T) {
	m := render(t, Page{Lang: "en", Title: "Title", Intro: "Intro"})
	if m.Text != "Intro\n" {
		t.Errorf("text = %q", m.Text)
	}
	if n := strings.Count(m.HTML, "<p "); n != 1 {
		t.Errorf("%d paragraphs, want the intro only: %s", n, m.HTML)
	}
	for _, empty := range []string{"<a ", panels[ToneWarning].Background} {
		if strings.Contains(m.HTML, empty) {
			t.Errorf("%q belongs to a part that is empty: %s", empty, m.HTML)
		}
	}
}

// Mail apps block images and drop fonts, scripts and style sheets.
func TestPageLoadsNothing(t *testing.T) {
	m := render(t, fullPage())
	for _, bad := range []string{"<img", "<link", "<script", "<style", "url(", "src=", "var(", "ZgotmplZ"} {
		if strings.Contains(m.HTML, bad) {
			t.Errorf("the page has %q", bad)
		}
	}
	if strings.Count(m.HTML, "<!--[if mso]>") != 2 {
		t.Error("the parts for Outlook are gone")
	}
}

func TestPreviewShowsTheCodeOnlyWithoutAButton(t *testing.T) {
	p := fullPage()
	if got := p.Preview(); got != "Intro" {
		t.Errorf("with a button: %q", got)
	}
	p.Button = ""
	if got := p.Preview(); got != "Intro 483920" {
		t.Errorf("code only: %q", got)
	}
}

func TestPageEscapesWords(t *testing.T) {
	const nasty = `<a href="x">&`
	p := fullPage()
	p.Button, p.URL = "", ""
	p.Title, p.Intro, p.CodeLabel, p.Code, p.CodeNote, p.Next, p.Alert, p.Footer = nasty, nasty, nasty, nasty, nasty, nasty, nasty, nasty
	p.Facts, p.Small = []Fact{{nasty, nasty}}, []string{nasty}
	if m := render(t, p); strings.Contains(m.HTML, "<a ") || !strings.Contains(html.UnescapeString(m.HTML), nasty) {
		t.Errorf("not escaped: %s", m.HTML)
	}
}

// The emails follow the site: when its colours change, this says which ones to copy.
func TestColoursAreTheOnesOfTheSite(t *testing.T) {
	css, err := os.ReadFile("../../../../frontend/src/styles/tokens.generated.css")
	if err != nil {
		t.Fatal(err)
	}
	light, _, found := strings.Cut(string(css), `[data-theme="dark"]`)
	if !found {
		t.Fatal("the dark colours are not after the light ones any more")
	}
	tokens := map[string]string{}
	for _, m := range regexp.MustCompile(`(--md-[\w-]+): ([^;]+);`).FindAllStringSubmatch(light, -1) {
		tokens[m[1]] = m[2]
	}
	site := func(role string) string {
		value := tokens["--md-sys-color-"+role]
		for strings.HasPrefix(value, "var(") {
			value = tokens[strings.TrimSuffix(strings.TrimPrefix(value, "var("), ")")]
		}
		return value
	}
	check := func(role, got string) {
		if want := site(role); want == "" || got != want {
			t.Errorf("%s is %q here and %q on the site", role, got, want)
		}
	}
	for role, got := range palette {
		if role == "surface" {
			role = "surface-container-lowest"
		}
		check(role, got)
	}
	for tone, role := range map[Tone]string{
		ToneInfo: "status-info", ToneSuccess: "status-success", ToneNeutral: "status-neutral",
		ToneWarning: "status-warning", ToneAttention: "status-attention", ToneError: "error",
	} {
		check(role+"-container", panels[tone].Background)
		check("on-"+role+"-container", panels[tone].Text)
	}
}
