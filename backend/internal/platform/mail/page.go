package mail

import (
	"fmt"
	"html/template"
	"strings"
)

// Tone is what a page's colours mean, as on the site.
type Tone int

const (
	ToneInfo Tone = iota
	ToneSuccess
	ToneNeutral
	ToneWarning
	ToneAttention
	ToneError
)

// Page is the look every email shares: the logo and the title on a coloured panel,
// then the parts that are filled in, from top to bottom in the order of the fields.
// The words are the caller's.
type Page struct {
	Lang  string
	Tone  Tone
	Title string // in the HTML only: in the text the subject says it
	Intro string

	Button string
	URL    string

	CodeLabel string
	Code      string
	CodeNote  string

	Facts []Fact
	Next  string // what to do now
	Alert string // set apart: what to do if something is wrong
	Small []string

	Footer string // in the HTML only
}

// Fact is one line of a list, like an amount or a time.
type Fact struct{ Name, Value string }

// Message renders p as both versions of an email.
func (p Page) Message(from, to, subject string) (Message, error) {
	var body strings.Builder
	if err := pageHTML.Execute(&body, p); err != nil {
		return Message{}, fmt.Errorf("mail: render: %w", err)
	}
	return Message{From: from, To: to, Subject: subject, Text: p.text(), HTML: body.String()}, nil
}

func (p Page) text() string {
	facts := make([]string, len(p.Facts))
	for i, f := range p.Facts {
		facts[i] = f.Name + ": " + f.Value
	}
	parts := append([]string{p.Intro, p.URL, p.CodeLabel, p.Code, p.CodeNote, strings.Join(facts, "\n"), p.Next, p.Alert}, p.Small...)
	var filled []string
	for _, part := range parts {
		if part != "" {
			filled = append(filled, part)
		}
	}
	return strings.Join(filled, "\n\n") + "\n"
}

// Preview is what an inbox shows beside the subject.
func (p Page) Preview() string {
	if p.Code != "" && p.Button == "" {
		return p.Intro + " " + p.Code
	}
	return p.Intro
}

// Panel is the colours of the panel with the title.
func (p Page) Panel() pair { return panels[p.Tone] }

// pair is a background and the colour of the text on it.
type pair struct{ Background, Text string }

// The light colours of the site (frontend/src/styles/tokens.generated.css), written out
// because mail apps know no CSS variables. page_test.go compares them.
var (
	panels = map[Tone]pair{
		ToneInfo:      {"#dee0ff", "#000f5d"},
		ToneSuccess:   {"#d5ed86", "#171e00"},
		ToneNeutral:   {"#e4e1e7", "#454650"},
		ToneWarning:   {"#ffddb5", "#2a1800"},
		ToneAttention: {"#ffb59d", "#390c00"},
		ToneError:     {"#ffdad5", "#410002"},
	}
	palette = map[string]string{
		"primary":            "#1c3fe7",
		"on-primary":         "#ffffff",
		"surface":            "#ffffff", // the card: surface-container-lowest
		"surface-container":  "#efedf3",
		"on-surface":         "#1b1b20",
		"on-surface-variant": "#454650",
	}
)

// outlookOnly is for Outlook on Windows, which knows no max-width.
func outlookOnly(markup string) template.HTML {
	return template.HTML("<!--[if mso]>" + markup + "<![endif]-->") //nolint:gosec // only constants of this file
}

// Mail apps drop much of CSS, so this is tables with a style on every element, and
// nothing that must be loaded: many apps block images. bgcolor is for Outlook, which
// draws no background of a link and leaves the corners square.
var pageHTML = template.Must(template.New("mail").Funcs(template.FuncMap{
	"color": func(role string) string { return palette[role] },
	"alert": func() pair { return panels[ToneWarning] },
	"outlookStart": func() template.HTML {
		return outlookOnly(`<table role="presentation" width="520" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td>`)
	},
	"outlookEnd": func() template.HTML { return outlookOnly(`</td></tr></table>`) },
}).Parse(`<!DOCTYPE html>
<html lang="{{.Lang}}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>{{.Title}}</title>
</head>
<body style="margin:0;padding:0;background:{{color "surface-container"}};">
<div style="display:none;max-height:0;overflow:hidden;">{{.Preview}}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{{color "surface-container"}}" style="background:{{color "surface-container"}};">
<tr><td align="center" style="padding:32px 12px;">
{{outlookStart}}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;margin:0 auto;text-align:left;color:{{color "on-surface"}};font-family:'Google Sans Flex','Google Sans',-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:24px;">
<tr><td bgcolor="{{color "surface"}}" style="padding:12px;border-radius:32px;background:{{color "surface"}};">

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td bgcolor="{{.Panel.Background}}" style="padding:24px;border-radius:24px;background:{{.Panel.Background}};color:{{.Panel.Text}};">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="44" height="44" align="center" aria-hidden="true" bgcolor="{{color "primary"}}" style="width:44px;height:44px;border-radius:14px 22px;background:{{color "primary"}};color:{{color "on-primary"}};font-size:18px;line-height:24px;font-weight:800;">Ez</td>
<td style="padding-left:10px;color:{{.Panel.Text}};font-size:20px;line-height:28px;font-weight:800;">EzCV</td>
</tr></table>
<h1 style="margin:40px 0 0;color:{{.Panel.Text}};font-size:28px;line-height:36px;font-weight:800;letter-spacing:-0.5px;">{{.Title}}</h1>
</td></tr>
</table>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td style="padding:24px 12px 12px;">
<p style="margin:0 0 20px;">{{.Intro}}</p>
{{- if .Button}}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;"><tr><td bgcolor="{{color "primary"}}" style="border-radius:28px;background:{{color "primary"}};"><a href="{{.URL}}" style="display:inline-block;padding:16px 28px;border-radius:28px;color:{{color "on-primary"}};font-size:16px;line-height:24px;font-weight:700;text-decoration:none;">{{.Button}}</a></td></tr></table>
{{- end}}
{{- if .Code}}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;"><tr><td align="center" bgcolor="{{color "surface-container"}}" style="padding:20px 16px;border-radius:20px;background:{{color "surface-container"}};color:{{color "on-surface-variant"}};font-size:14px;line-height:20px;">
{{- if .CodeLabel}}<p style="margin:0 0 8px;">{{.CodeLabel}}</p>{{end}}
<p style="margin:0;padding-left:8px;color:{{color "on-surface"}};font-size:40px;line-height:52px;font-weight:800;letter-spacing:8px;white-space:nowrap;">{{.Code}}</p>
{{- if .CodeNote}}<p style="margin:8px 0 0;">{{.CodeNote}}</p>{{end}}
</td></tr></table>
{{- end}}
{{- if .Facts}}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;"><tr><td bgcolor="{{color "surface-container"}}" style="padding:20px 20px 8px;border-radius:20px;background:{{color "surface-container"}};">
{{- range .Facts}}
<p style="margin:0 0 12px;overflow-wrap:anywhere;"><span style="color:{{color "on-surface-variant"}};font-size:14px;line-height:20px;">{{.Name}}</span><br><strong style="font-weight:700;">{{.Value}}</strong></p>
{{- end}}
</td></tr></table>
{{- end}}
{{- if .Next}}
<p style="margin:0 0 20px;">{{.Next}}</p>
{{- end}}
{{- if .Alert}}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;"><tr><td bgcolor="{{alert.Background}}" style="padding:16px 20px;border-radius:20px;background:{{alert.Background}};color:{{alert.Text}};">{{.Alert}}</td></tr></table>
{{- end}}
{{- range .Small}}
<p style="margin:0 0 12px;color:{{color "on-surface-variant"}};font-size:14px;line-height:20px;">{{.}}</p>
{{- end}}
</td></tr>
</table>

</td></tr>
{{- if .Footer}}
<tr><td align="center" style="padding:20px 24px 0;color:{{color "on-surface-variant"}};font-size:12px;line-height:16px;">{{.Footer}}</td></tr>
{{- end}}
</table>
{{outlookEnd}}
</td></tr>
</table>
</body>
</html>
`))
