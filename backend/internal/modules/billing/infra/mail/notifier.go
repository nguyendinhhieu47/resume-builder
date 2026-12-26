// Package mail writes billing's mails to the owner, in Vietnamese, and hands
// them to the platform mail transport.
package mail

import (
	"context"
	"fmt"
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
	facts := []platformmail.Fact{
		{Name: "Số tiền", Value: amount},
		// Ours is what `ezcv credits` takes; SePay's is for looking it up there.
		{Name: "Mã giao dịch EzCV", Value: a.TransactionID.String()},
		{Name: "Mã giao dịch SePay", Value: id},
		{Name: "Thời gian", Value: clock(a.OccurredAt)},
	}
	if a.OrderCode != "" {
		facts = append(facts, platformmail.Fact{Name: "Mã đơn", Value: a.OrderCode})
	}
	return n.send(ctx, "EzCV: một khoản tiền cần bạn xem", platformmail.Page{
		Tone: platformmail.ToneAttention, Title: "Một khoản tiền cần bạn xem", Intro: text[0], Facts: facts, Next: text[1],
	})
}

func (n *Notifier) SendBudgetAlert(ctx context.Context, a domain.BudgetAlert) error {
	month := a.Month.Format("01/2006")
	p := platformmail.Page{
		Tone:  platformmail.ToneWarning,
		Title: fmt.Sprintf("Chi phí AI đã tới %d%% ngân sách", a.Step),
		Intro: fmt.Sprintf("Chi phí AI của EzCV trong tháng %s đã tới %d%% ngân sách.", month, a.Step),
		Next:  "Khi hết ngân sách, AI của EzCV và việc bán lượt sẽ tạm dừng tới tháng sau. Nếu muốn chạy tiếp, bạn tăng EZCV_AI_TOTAL_BUDGET_USD.",
	}
	subject := fmt.Sprintf("EzCV: chi phí AI đã tới %d%% ngân sách tháng", a.Step)
	if a.Step >= 100 {
		subject = "EzCV: AI đã tạm dừng vì hết ngân sách tháng"
		p.Tone, p.Title = platformmail.ToneError, "AI đã tạm dừng"
		p.Intro = fmt.Sprintf("Chi phí AI của EzCV đã dùng hết ngân sách tháng %s. AI của EzCV và việc bán lượt đang tạm dừng.", month)
		p.Next = fmt.Sprintf("Mọi thứ tự chạy lại lúc %s, lượt của khách vẫn còn nguyên. Nếu muốn chạy lại ngay, bạn tăng EZCV_AI_TOTAL_BUDGET_USD.", clock(a.ResumesAt))
	}
	p.Facts = []platformmail.Fact{{Name: "Đã dùng", Value: usd(a.Used)}, {Name: "Ngân sách tháng", Value: usd(a.Limit)}}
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

func (n *Notifier) send(ctx context.Context, subject string, p platformmail.Page) error {
	p.Lang, p.Footer = "vi", "Email này chỉ gửi cho chủ EzCV."
	m, err := p.Message(n.from, n.to, subject)
	if err != nil {
		return err
	}
	return n.transport.Send(ctx, m)
}
