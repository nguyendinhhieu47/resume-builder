package mail

import (
	"context"
	"errors"
	"html"
	"strings"
	"testing"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	platformmail "github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/mail"
)

var (
	locales  = []string{"vi", "en", "zh-CN", "zh-TW", "ja", "ko"}
	purposes = []domain.ChallengePurpose{domain.PurposeVerifyEmail, domain.PurposeChangeEmail, domain.PurposeResetPassword}
	notices  = []domain.NoticeKind{domain.NoticePasswordChanged, domain.NoticeEmailChanged, domain.NoticeAccountDeleted}
)

type captured struct {
	disabled bool
	err      error
	sent     []platformmail.Message
}

func (c *captured) Enabled() bool { return !c.disabled }

func (c *captured) Send(_ context.Context, m platformmail.Message) error {
	c.sent = append(c.sent, m)
	return c.err
}

func sendCode(t *testing.T, p domain.ChallengePurpose, code, locale string) platformmail.Message {
	t.Helper()
	transport := &captured{}
	n := NewNotifier(transport, "EzCV <no-reply@ezcv.test>", "help@ezcv.test")
	if err := n.SendCode(context.Background(), "an@example.com", p, code, locale); err != nil {
		t.Fatalf("send %s/%s: %v", p, locale, err)
	}
	return transport.sent[0]
}

func sendNotice(t *testing.T, support string, k domain.NoticeKind, locale string) platformmail.Message {
	t.Helper()
	transport := &captured{}
	n := NewNotifier(transport, "EzCV <no-reply@ezcv.test>", support)
	if err := n.SendNotice(context.Background(), "an@example.com", k, locale); err != nil {
		t.Fatalf("send %s/%s: %v", k, locale, err)
	}
	return transport.sent[0]
}

func assertComplete(t *testing.T, name string, m platformmail.Message) {
	t.Helper()
	if m.From != "EzCV <no-reply@ezcv.test>" || m.To != "an@example.com" || m.Subject == "" || m.Text == "" || m.HTML == "" {
		t.Errorf("%s: incomplete message %+v", name, m)
	}
	for _, body := range []string{m.Text, m.HTML} {
		if !strings.Contains(body, "EzCV") || strings.Contains(body, "%!") || strings.Contains(body, "%s") {
			t.Errorf("%s: bad body %q", name, body)
		}
	}
}

func TestCodeMessages(t *testing.T) {
	seen := map[string]string{}
	for _, locale := range locales {
		for _, p := range purposes {
			name := locale + "/" + string(p)
			m := sendCode(t, p, "483920", locale)
			assertComplete(t, name, m)
			for part, body := range map[string]string{"text": m.Text, "html": m.HTML} {
				if !strings.Contains(body, "483920") || !strings.Contains(body, "30") {
					t.Errorf("%s: %s must give the code and how long it lasts: %q", name, part, body)
				}
			}
			lower := strings.ToLower(m.HTML)
			if strings.Contains(lower, "<a ") || strings.Contains(lower, "<a>") || strings.Contains(lower, "href") || strings.Contains(m.Text, "://") {
				t.Errorf("%s: code emails carry no link", name)
			}
			if strings.Contains(m.Text, "help@ezcv.test") {
				t.Errorf("%s: the support address belongs in notices only", name)
			}
			if other, dup := seen[m.Text]; dup {
				t.Errorf("%s has the same text as %s", name, other)
			}
			seen[m.Text] = name
		}
	}
}

func TestNoticeMessages(t *testing.T) {
	seen := map[string]string{}
	for _, locale := range locales {
		for _, k := range notices {
			name := locale + "/" + string(k)
			with := sendNotice(t, "help@ezcv.test", k, locale)
			assertComplete(t, name, with)
			without := sendNotice(t, "", k, locale)
			assertComplete(t, name, without)
			for _, body := range []string{with.Text, with.HTML} {
				if !strings.Contains(body, "help@ezcv.test") {
					t.Errorf("%s: support address missing: %q", name, body)
				}
			}
			if strings.Contains(without.Text+without.HTML, "@") {
				t.Errorf("%s: no address without a support address: %q", name, without.Text)
			}
			if other, dup := seen[without.Text]; dup {
				t.Errorf("%s has the same text as %s", name, other)
			}
			seen[without.Text] = name
		}
	}
}

func TestUnknownLocaleFallsBackToEnglish(t *testing.T) {
	for _, locale := range []string{"", "fr", "../vi"} {
		if got, want := sendCode(t, domain.PurposeVerifyEmail, "483920", locale), sendCode(t, domain.PurposeVerifyEmail, "483920", "en"); got != want {
			t.Errorf("%q: got %+v", locale, got)
		}
		if got, want := sendNotice(t, "", domain.NoticeEmailChanged, locale), sendNotice(t, "", domain.NoticeEmailChanged, "en"); got != want {
			t.Errorf("%q: got %+v", locale, got)
		}
	}
}

func TestHTMLEscapesValues(t *testing.T) {
	const nasty = `<a href="x">&`
	for name, m := range map[string]platformmail.Message{
		"code":    sendCode(t, domain.PurposeVerifyEmail, nasty, "en"),
		"support": sendNotice(t, nasty, domain.NoticePasswordChanged, "en"),
	} {
		if strings.Contains(m.HTML, "<a ") || !strings.Contains(html.UnescapeString(m.HTML), nasty) {
			t.Errorf("%s: value not escaped: %s", name, m.HTML)
		}
	}
}

func TestNotifier_UnknownKindAndTransportErrors(t *testing.T) {
	transport := &captured{}
	n := NewNotifier(transport, "from@ezcv.test", "")
	if err := n.SendCode(context.Background(), "an@example.com", "nope", "1", "en"); err == nil {
		t.Error("unknown purpose must be an error")
	}
	if err := n.SendNotice(context.Background(), "an@example.com", "nope", "en"); err == nil {
		t.Error("unknown kind must be an error")
	}
	if len(transport.sent) != 0 {
		t.Errorf("nothing may be sent: %+v", transport.sent)
	}

	transport.err = errors.New("boom")
	if err := n.SendNotice(context.Background(), "an@example.com", domain.NoticeAccountDeleted, "en"); !errors.Is(err, transport.err) {
		t.Errorf("err = %v", err)
	}
	if !n.Enabled() {
		t.Error("enabled follows the transport")
	}
	transport.disabled = true
	if n.Enabled() {
		t.Error("enabled follows the transport")
	}
}
