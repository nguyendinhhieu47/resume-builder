// Package mail writes identity's emails in the six interface languages and
// hands them to the platform mail transport.
package mail

import (
	"context"
	"fmt"
	"html/template"
	"strings"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	platformmail "github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/mail"
)

// Notifier implements domain.Notifier.
type Notifier struct {
	transport    platformmail.Transport
	from         string
	supportEmail string // empty: notices promise no help
	siteOrigin   string // empty: emails have no button
}

var _ domain.Notifier = (*Notifier)(nil)

func NewNotifier(transport platformmail.Transport, from, supportEmail, siteOrigin string) *Notifier {
	return &Notifier{transport: transport, from: from, supportEmail: supportEmail, siteOrigin: strings.TrimRight(siteOrigin, "/")}
}

func (n *Notifier) Enabled() bool { return n.transport.Enabled() }

func (n *Notifier) SendCode(ctx context.Context, m domain.CodeMail) error {
	t := textsFor(m.Locale)
	msg, ok := t.codes[m.Purpose]
	if !ok {
		return fmt.Errorf("mail: no text for code purpose %q", m.Purpose)
	}
	p := page{Lang: t.lang, Intro: msg.body, Code: m.Code}
	validFor, ignore := t.validFor, t.ignore
	if m.Purpose == domain.PurposeResetPassword {
		ignore = t.ignoreReset
		if n.siteOrigin != "" && m.ResetToken != "" {
			p.Intro, p.Button, p.OrCode, validFor = t.reset.body, t.reset.button, t.reset.orCode, t.reset.validFor
			// After the #, which browsers send to no server, so no log holds it.
			p.URL = n.siteOrigin + "/forgot-password#token=" + m.ResetToken
		}
	}
	p.After = []string{fmt.Sprintf(validFor, int(domain.CodeTTL.Minutes())), ignore}
	return n.send(ctx, m.To, msg.subject, p)
}

func (n *Notifier) SendNotice(ctx context.Context, to string, k domain.NoticeKind, locale string) error {
	t := textsFor(locale)
	msg, ok := t.notices[k]
	if !ok {
		return fmt.Errorf("mail: no text for notice %q", k)
	}
	after := []string{msg.notYou}
	if n.supportEmail != "" {
		after = append(after, fmt.Sprintf(t.support, n.supportEmail))
	}
	return n.send(ctx, to, msg.subject, page{Lang: t.lang, Intro: msg.body, After: after})
}

// page is one email body: a paragraph, a button and a code if there are any, more
// paragraphs.
type page struct {
	Lang   string
	Intro  string
	Button string
	URL    string
	OrCode string // between the button and the code
	Code   string
	After  []string
}

// The button looks like the filled button of the site: --md-sys-color-primary and
// --md-sys-color-on-primary. The colour is on the cell too, because Outlook draws no
// padding or background of a link.
var htmlPage = template.Must(template.New("mail").Parse(`<!DOCTYPE html>
<html lang="{{.Lang}}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:24px;background:#ffffff;color:#1f1f1f;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:1.5;">
<div style="max-width:480px;margin:0 auto;">
<p style="margin:0 0 24px;font-size:20px;font-weight:bold;">EzCV</p>
<p style="margin:0 0 16px;">{{.Intro}}</p>
{{if .Button}}<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;"><tr><td bgcolor="#1c3fe7" style="border-radius:24px;background:#1c3fe7;"><a href="{{.URL}}" style="display:inline-block;padding:12px 24px;border-radius:24px;color:#ffffff;font-size:16px;line-height:24px;font-weight:600;text-decoration:none;">{{.Button}}</a></td></tr></table>
{{end}}{{if .OrCode}}<p style="margin:0 0 16px;">{{.OrCode}}</p>
{{end}}{{if .Code}}<p style="margin:0 0 16px;font-size:32px;font-weight:bold;letter-spacing:8px;">{{.Code}}</p>
{{end}}{{range .After}}<p style="margin:0 0 16px;">{{.}}</p>
{{end}}</div>
</body>
</html>
`))

func (n *Notifier) send(ctx context.Context, to, subject string, p page) error {
	var body strings.Builder
	if err := htmlPage.Execute(&body, p); err != nil {
		return fmt.Errorf("mail: render: %w", err)
	}
	var paragraphs []string
	for _, text := range append([]string{p.Intro, p.URL, p.OrCode, p.Code}, p.After...) {
		if text != "" {
			paragraphs = append(paragraphs, text)
		}
	}
	return n.transport.Send(ctx, platformmail.Message{
		From:    n.from,
		To:      to,
		Subject: subject,
		Text:    strings.Join(paragraphs, "\n\n") + "\n",
		HTML:    body.String(),
	})
}
