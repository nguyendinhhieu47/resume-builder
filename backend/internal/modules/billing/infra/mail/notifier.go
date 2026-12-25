// Package mail writes billing's mails to the owner, in Vietnamese, and hands
// them to the platform mail transport.
package mail

import (
	"context"
	"fmt"
	"html/template"
	"strconv"
	"strings"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	platformmail "github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/mail"
)

// Notifier implements domain.OwnerNotifier.
type Notifier struct {
	transport platformmail.Transport
	from, to  string
}

var _ domain.OwnerNotifier = (*Notifier)(nil)

// NewNotifier sends to the support address; without one it is not enabled.
func NewNotifier(transport platformmail.Transport, from, to string) *Notifier {
	return &Notifier{transport: transport, from: from, to: to}
}

func (n *Notifier) Enabled() bool { return n.to != "" && n.transport.Enabled() }

// reasons say what happened and what the owner can do.
var reasons = map[domain.AttentionReason][2]string{
	domain.AttentionShort: {
		"Khách chuyển ít hơn giá gói nên chưa được cộng lượt.",
		"Bạn có thể cộng lượt cho khách, hoặc hoàn lại tiền.",
	},
	domain.AttentionExcess: {
		"Khách chuyển nhiều hơn giá gói. Lượt của gói đã được cộng.",
		"Bạn xem có cần hoàn lại phần dư không nhé. Xong thì đóng khoản này bằng lệnh ezcv credits dismiss: khách vẫn giữ số lượt đã nhận.",
	},
	domain.AttentionNoOrder: {
		"Nội dung chuyển khoản không có mã đơn nào của EzCV nên chưa cộng lượt cho ai.",
		"Bạn mở giao dịch này ở SePay hoặc ngân hàng để xem ai đã chuyển.",
	},
	domain.AttentionOldOrder: {
		"Đơn này đã quá 30 ngày nên chưa được cộng lượt.",
		"Bạn có thể cộng lượt cho khách, hoặc hoàn lại tiền.",
	},
	domain.AttentionAccountDeleted: {
		"Tài khoản đặt đơn này đã bị xóa nên không cộng lượt được.",
		"Bạn xem có cần hoàn lại tiền không nhé.",
	},
	domain.AttentionOtherAccount: {
		"Khách trả tiền cho đơn này vào một tài khoản khác của bạn, không phải tài khoản bán lượt. Chưa có lượt nào được cộng.",
		"Nếu tiền đã về, bạn có thể cộng lượt cho khách, hoặc hoàn lại tiền.",
	},
	domain.AttentionPossibleRepeat: {
		"Khoản này có thể là một giao dịch đã được ghi nhận trước đó, chỉ khác vài chi tiết, nên chưa được cộng lượt.",
		"Bạn xem sao kê ngân hàng: nếu khách chuyển hai lần thì cộng thêm lượt hoặc hoàn lại tiền, nếu chỉ một lần thì đóng khoản này bằng lệnh ezcv credits dismiss.",
	},
	domain.AttentionIDReused: {
		"SePay báo giao dịch này bằng một mã đã dùng cho giao dịch khác nên chưa được cộng lượt.",
		"Bạn so với sao kê ngân hàng: nếu đây là khoản tiền riêng thì cộng lượt cho khách, hoặc hoàn lại tiền.",
	},
	domain.AttentionUnreadable: {
		"SePay báo có tiền vào nhưng EzCV không đọc được hết thông tin nên chưa được cộng lượt.",
		"Bạn mở giao dịch này ở SePay hoặc ngân hàng, và xem đơn đã có lượt chưa trước khi cộng cho khách.",
	},
}

const unknown = "không đọc được"

func (n *Notifier) SendAttention(ctx context.Context, a domain.Attention) error {
	text, ok := reasons[a.Reason]
	if !ok {
		return fmt.Errorf("mail: no text for reason %q", a.Reason)
	}
	amount, id := vnd(a.AmountVND), a.ProviderID
	if a.AmountVND == 0 {
		amount = unknown
	}
	if domain.IsMadeUpID(id) {
		id = unknown
	}
	facts := []fact{
		{"Số tiền", amount},
		// Ours is what `ezcv credits` takes; SePay's is for looking it up there.
		{"Mã giao dịch EzCV", a.TransactionID.String()},
		{"Mã giao dịch SePay", id},
		{"Thời gian", clock(a.OccurredAt)},
	}
	if a.OrderCode != "" {
		facts = append(facts, fact{"Mã đơn", a.OrderCode})
	}
	return n.send(ctx, "EzCV: một khoản tiền cần bạn xem", page{Intro: text[0], Facts: facts, After: text[1]})
}

func (n *Notifier) SendBudgetAlert(ctx context.Context, a domain.BudgetAlert) error {
	month := a.Month.Format("01/2006")
	p := page{
		Intro: fmt.Sprintf("Chi phí AI của EzCV trong tháng %s đã tới %d%% ngân sách.", month, a.Step),
		After: "Khi hết ngân sách, AI của EzCV và việc bán lượt sẽ tạm dừng tới tháng sau. Nếu muốn chạy tiếp, bạn tăng EZCV_AI_TOTAL_BUDGET_USD.",
	}
	subject := fmt.Sprintf("EzCV: chi phí AI đã tới %d%% ngân sách tháng", a.Step)
	if a.Step >= 100 {
		subject = "EzCV: AI đã tạm dừng vì hết ngân sách tháng"
		p.Intro = fmt.Sprintf("Chi phí AI của EzCV đã dùng hết ngân sách tháng %s. AI của EzCV và việc bán lượt đang tạm dừng.", month)
		p.After = fmt.Sprintf("Mọi thứ tự chạy lại lúc %s, lượt của khách vẫn còn nguyên. Nếu muốn chạy lại ngay, bạn tăng EZCV_AI_TOTAL_BUDGET_USD.", clock(a.ResumesAt))
	}
	p.Facts = []fact{{"Đã dùng", usd(a.Used)}, {"Ngân sách tháng", usd(a.Limit)}}
	return n.send(ctx, subject, p)
}

// vnd writes 1025000 as "1.025.000đ".
func vnd(amount int64) string {
	s := strconv.FormatInt(amount, 10)
	for i := len(s) - 3; i > 0; i -= 3 {
		s = s[:i] + "." + s[i:]
	}
	return s + "đ"
}

func usd(micros int64) string {
	return strings.Replace(strconv.FormatFloat(float64(micros)/1_000_000, 'f', 2, 64), ".", ",", 1) + " USD"
}

func clock(t time.Time) string {
	return domain.InVietnam(t).Format("15:04 ngày 02/01/2006")
}

type fact struct{ Name, Value string }

// page is one mail: what happened, the facts, and what to do.
type page struct {
	Intro string
	Facts []fact
	After string
}

// It looks like identity's mails; modules do not share code.
var htmlPage = template.Must(template.New("mail").Parse(`<!DOCTYPE html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:24px;background:#ffffff;color:#1f1f1f;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:1.5;">
<div style="max-width:480px;margin:0 auto;">
<p style="margin:0 0 24px;font-size:20px;font-weight:bold;">EzCV</p>
<p style="margin:0 0 16px;">{{.Intro}}</p>
<p style="margin:0 0 16px;">{{range $i, $f := .Facts}}{{if $i}}<br>{{end}}{{$f.Name}}: <strong>{{$f.Value}}</strong>{{end}}</p>
<p style="margin:0 0 16px;">{{.After}}</p>
</div>
</body>
</html>
`))

func (n *Notifier) send(ctx context.Context, subject string, p page) error {
	var body strings.Builder
	if err := htmlPage.Execute(&body, p); err != nil {
		return fmt.Errorf("mail: render: %w", err)
	}
	lines := make([]string, len(p.Facts))
	for i, f := range p.Facts {
		lines[i] = f.Name + ": " + f.Value
	}
	return n.transport.Send(ctx, platformmail.Message{
		From:    n.from,
		To:      n.to,
		Subject: subject,
		Text:    p.Intro + "\n\n" + strings.Join(lines, "\n") + "\n\n" + p.After + "\n",
		HTML:    body.String(),
	})
}
