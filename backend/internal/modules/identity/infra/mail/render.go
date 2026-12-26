// Package mail writes identity's emails in the six interface languages and
// hands them to the platform mail transport.
package mail

import (
	"context"
	"fmt"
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
	minutes := int(domain.CodeTTL.Minutes())
	p := platformmail.Page{
		Lang: t.lang, Title: msg.title, Intro: msg.body,
		Code: m.Code, CodeNote: fmt.Sprintf(t.validFor, minutes),
		Small: []string{t.ignore}, Footer: t.footer,
	}
	if m.Purpose == domain.PurposeResetPassword {
		p.Small = []string{t.ignoreReset}
		if n.siteOrigin != "" && m.ResetToken != "" {
			p.Intro, p.Button, p.CodeLabel = t.reset.body, t.reset.button, t.reset.orCode
			p.CodeNote = fmt.Sprintf(t.reset.validFor, minutes)
			// After the #, which browsers send to no server, so no log holds it.
			p.URL = n.siteOrigin + "/forgot-password#token=" + m.ResetToken
		}
	}
	return n.send(ctx, m.To, msg.subject, p)
}

func (n *Notifier) SendNotice(ctx context.Context, to string, k domain.NoticeKind, locale string) error {
	t := textsFor(locale)
	msg, ok := t.notices[k]
	if !ok {
		return fmt.Errorf("mail: no text for notice %q", k)
	}
	p := platformmail.Page{
		Lang: t.lang, Tone: noticeTone(k), Title: msg.title, Intro: msg.body, Alert: msg.notYou, Footer: t.footer,
	}
	if n.supportEmail != "" {
		p.Small = []string{fmt.Sprintf(t.support, n.supportEmail)}
	}
	return n.send(ctx, to, msg.subject, p)
}

// noticeTone keeps the colour of success away from something that is gone.
func noticeTone(k domain.NoticeKind) platformmail.Tone {
	if k == domain.NoticeAccountDeleted {
		return platformmail.ToneNeutral
	}
	return platformmail.ToneSuccess
}

func (n *Notifier) send(ctx context.Context, to, subject string, p platformmail.Page) error {
	m, err := p.Message(n.from, to, subject)
	if err != nil {
		return err
	}
	return n.transport.Send(ctx, m)
}
