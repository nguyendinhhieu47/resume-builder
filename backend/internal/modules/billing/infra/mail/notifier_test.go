package mail

import (
	"context"
	"errors"
	"html"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	platformmail "github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/mail"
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

func contains(t *testing.T, name string, m platformmail.Message, parts ...string) {
	t.Helper()
	if m.From != "EzCV <no-reply@ezcv.test>" || m.To != "owner@ezcv.test" || m.Subject == "" {
		t.Errorf("%s: %+v", name, m)
	}
	for _, body := range []string{m.Text, html.UnescapeString(m.HTML)} {
		for _, part := range parts {
			if !strings.Contains(body, part) {
				t.Errorf("%s: %q is missing in %s", name, part, body)
			}
		}
		if strings.Contains(body, "%!") {
			t.Errorf("%s: bad text %s", name, body)
		}
	}
}

func TestAttentionMail(t *testing.T) {
	base := domain.Attention{
		TransactionID: uuid.MustParse("11111111-2222-4333-8444-555555555555"), ProviderID: "92704", AmountVND: 1_025_000, OrderCode: "EZCV7K2M9PQR",
		OccurredAt: time.Date(2026, 12, 31, 18, 5, 0, 0, time.UTC),
	}
	seen := map[string]bool{}
	for _, reason := range []domain.AttentionReason{
		domain.AttentionShort, domain.AttentionExcess, domain.AttentionNoOrder, domain.AttentionOldOrder, domain.AttentionAccountDeleted,
		domain.AttentionOtherAccount, domain.AttentionPossibleRepeat, domain.AttentionIDReused, domain.AttentionUnreadable,
	} {
		transport := &captured{}
		a := base
		a.Reason = reason
		if err := NewNotifier(transport, "EzCV <no-reply@ezcv.test>", "owner@ezcv.test").SendAttention(t.Context(), a); err != nil {
			t.Fatal(err)
		}
		m := transport.sent[0]
		contains(t, string(reason), m, "1.025.000đ", "Mã giao dịch EzCV: ", a.TransactionID.String(), "Mã giao dịch SePay: ", "92704", "EZCV7K2M9PQR", "01:05 ngày 01/01/2027")
		if seen[m.Text] {
			t.Errorf("%s has the text of another reason", reason)
		}
		seen[m.Text] = true
	}

	transport := &captured{}
	n := NewNotifier(transport, "EzCV <no-reply@ezcv.test>", "owner@ezcv.test")
	odd := base
	odd.Reason, odd.OrderCode, odd.ProviderID = domain.AttentionNoOrder, "", `<a href="x">&`
	if err := n.SendAttention(t.Context(), odd); err != nil {
		t.Fatal(err)
	}
	if m := transport.sent[0]; strings.Contains(m.HTML, "<a ") || !strings.Contains(html.UnescapeString(m.HTML), odd.ProviderID) || strings.Contains(m.Text, "Mã đơn") {
		t.Errorf("mail = %+v", m)
	}
	odd.Reason, odd.AmountVND, odd.ProviderID = domain.AttentionUnreadable, 0, domain.MadeUpID("abc")
	if err := n.SendAttention(t.Context(), odd); err != nil {
		t.Fatal(err)
	}
	contains(t, "unreadable", transport.sent[1], "Số tiền: ", "Mã giao dịch SePay: ", "không đọc được")
	if m := transport.sent[1]; strings.Contains(m.Text, "abc") || strings.Contains(m.Text, "0đ") {
		t.Errorf("mail = %s", m.Text)
	}
	transport.err = errors.New("boom")
	if err := n.SendAttention(t.Context(), odd); !errors.Is(err, transport.err) {
		t.Errorf("err = %v", err)
	}
}

func TestBudgetMail(t *testing.T) {
	alert := domain.BudgetAlert{
		Month: time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC), Used: 40_120_000, Limit: 50_000_000,
		ResumesAt: time.Date(2026, 12, 31, 17, 0, 0, 0, time.UTC),
	}
	for step, want := range map[int][]string{
		50: {"50%"}, 80: {"80%"}, 100: {"tạm dừng", "00:00 ngày 01/01/2027"},
	} {
		transport := &captured{}
		alert.Step = step
		if err := NewNotifier(transport, "EzCV <no-reply@ezcv.test>", "owner@ezcv.test").SendBudgetAlert(t.Context(), alert); err != nil {
			t.Fatal(err)
		}
		contains(t, "budget", transport.sent[0], append(want, "12/2026", "40,12 USD", "50,00 USD", "EZCV_AI_TOTAL_BUDGET_USD")...)
	}
}

func TestEnabled(t *testing.T) {
	for _, tc := range []struct {
		disabled bool
		to       string
		want     bool
	}{{false, "owner@ezcv.test", true}, {true, "owner@ezcv.test", false}, {false, "", false}} {
		if got := NewNotifier(&captured{disabled: tc.disabled}, "from", tc.to).Enabled(); got != tc.want {
			t.Errorf("%+v: %v", tc, got)
		}
	}
}

// Such a transfer stays in the list of open ones until the owner closes it.
func TestNotifier_SaysHowToCloseIt(t *testing.T) {
	for _, reason := range []domain.AttentionReason{domain.AttentionPossibleRepeat, domain.AttentionExcess} {
		transport := &captured{}
		n := NewNotifier(transport, "EzCV <no-reply@ezcv.test>", "owner@ezcv.test")
		if err := n.SendAttention(t.Context(), domain.Attention{Reason: reason}); err != nil {
			t.Fatal(err)
		}
		if text := transport.sent[0].Text; !strings.Contains(text, "ezcv credits dismiss") {
			t.Errorf("%s: the mail does not name the command that closes the transfer:\n%s", reason, text)
		}
	}
}
