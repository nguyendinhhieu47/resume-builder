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
}

var _ domain.Notifier = (*Notifier)(nil)

func NewNotifier(transport platformmail.Transport, from, supportEmail string) *Notifier {
	return &Notifier{transport: transport, from: from, supportEmail: supportEmail}
}

func (n *Notifier) Enabled() bool { return n.transport.Enabled() }

func (n *Notifier) SendCode(ctx context.Context, to string, p domain.ChallengePurpose, code, locale string) error {
	t := textsFor(locale)
	msg, ok := t.codes[p]
	if !ok {
		return fmt.Errorf("mail: no text for code purpose %q", p)
	}
	ignore := t.ignore
	if p == domain.PurposeResetPassword {
		ignore = t.ignoreReset
	}
	return n.send(ctx, to, msg.subject, page{
		Lang:  t.lang,
		Intro: msg.body,
		Code:  code,
		After: []string{fmt.Sprintf(t.validFor, int(domain.CodeTTL.Minutes())), ignore},
	})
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

// page is one email body: a paragraph, the code if there is one, more paragraphs.
type page struct {
	Lang  string
	Intro string
	Code  string
	After []string
}

var htmlPage = template.Must(template.New("mail").Parse(`<!DOCTYPE html>
<html lang="{{.Lang}}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:24px;background:#ffffff;color:#1f1f1f;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:1.5;">
<div style="max-width:480px;margin:0 auto;">
<p style="margin:0 0 24px;font-size:20px;font-weight:bold;">EzCV</p>
<p style="margin:0 0 16px;">{{.Intro}}</p>
{{if .Code}}<p style="margin:0 0 16px;font-size:32px;font-weight:bold;letter-spacing:8px;">{{.Code}}</p>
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
	paragraphs := []string{p.Intro}
	if p.Code != "" {
		paragraphs = append(paragraphs, p.Code)
	}
	paragraphs = append(paragraphs, p.After...)
	return n.transport.Send(ctx, platformmail.Message{
		From:    n.from,
		To:      to,
		Subject: subject,
		Text:    strings.Join(paragraphs, "\n\n") + "\n",
		HTML:    body.String(),
	})
}
