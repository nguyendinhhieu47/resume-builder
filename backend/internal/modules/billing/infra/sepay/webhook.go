// Package sepay talks to SePay, which watches the owner's bank account: it
// reports each transfer to a webhook and lists them on request.
// Documentation: https://developer.sepay.vn
package sepay

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const (
	provider = "sepay"
	// timeLayout is how SePay writes a time, always that of Vietnam.
	timeLayout = "2006-01-02 15:04:05"
	// A late or repeated delivery still counts; repeats are harmless.
	maxAge    = 24 * time.Hour
	maxFuture = 5 * time.Minute
)

// Webhook reads what SePay posts.
type Webhook struct {
	secret []byte
	now    func() time.Time
}

func NewWebhook(secret string) *Webhook {
	return &Webhook{secret: []byte(secret), now: time.Now}
}

type webhookBody struct {
	ID              json.Number `json:"id"`
	AccountNumber   string      `json:"accountNumber"`
	SubAccount      string      `json:"subAccount"`
	Content         string      `json:"content"`
	TransferType    string      `json:"transferType"`
	TransferAmount  json.Number `json:"transferAmount"`
	ReferenceCode   string      `json:"referenceCode"`
	TransactionDate string      `json:"transactionDate"`
}

// Read checks the signature over the body as it was sent, then the body. It
// gives Unauthorized for the first and Validation for the second.
func (w *Webhook) Read(header http.Header, body []byte) (domain.Transfer, error) {
	if !w.signed(header.Get("X-SePay-Signature"), header.Get("X-SePay-Timestamp"), body) {
		return domain.Transfer{}, errs.Unauthorized("INVALID_SIGNATURE", "Invalid or missing signature")
	}
	var b webhookBody
	if err := json.Unmarshal(body, &b); err != nil {
		return domain.Transfer{}, errs.Validation("INVALID_TRANSFER", "The body is not a transfer")
	}
	t, err := transfer(b.ID, b.AccountNumber, b.TransferAmount, b.TransactionDate)
	if err != nil {
		return domain.Transfer{}, errs.Validation("INVALID_TRANSFER", err.Error())
	}
	switch b.TransferType {
	case "in":
		t.Incoming = true
	case "out":
	default:
		return domain.Transfer{}, errs.Validation("INVALID_TRANSFER", "unknown direction")
	}
	t.Source, t.SubAccount, t.Content, t.Reference = domain.SourceWebhook, b.SubAccount, b.Content, b.ReferenceCode
	return t, nil
}

func (w *Webhook) signed(signature, timestamp string, body []byte) bool {
	sentAt, err := strconv.ParseInt(timestamp, 10, 64)
	if err != nil || len(w.secret) == 0 {
		return false
	}
	if age := w.now().Unix() - sentAt; age > int64(maxAge.Seconds()) || age < -int64(maxFuture.Seconds()) {
		return false
	}
	given, ok := strings.CutPrefix(signature, "sha256=")
	if !ok {
		return false
	}
	sum, err := hex.DecodeString(given)
	if err != nil {
		return false
	}
	mac := hmac.New(sha256.New, w.secret)
	mac.Write([]byte(timestamp + "."))
	mac.Write(body)
	return hmac.Equal(sum, mac.Sum(nil))
}

// transfer reads what the webhook and the list have in common. Its errors name
// the field, never its value.
func transfer(id json.Number, account string, amount json.Number, date string) (domain.Transfer, error) {
	if n, err := strconv.ParseInt(id.String(), 10, 64); err != nil || n < 0 {
		return domain.Transfer{}, errors.New("unreadable id")
	}
	if account == "" {
		return domain.Transfer{}, errors.New("no account")
	}
	vnd, err := wholeVND(amount.String())
	if err != nil {
		return domain.Transfer{}, err
	}
	at, err := domain.ParseInVietnam(timeLayout, date)
	if err != nil {
		return domain.Transfer{}, errors.New("unreadable time")
	}
	return domain.Transfer{Provider: provider, ID: id.String(), Account: account, AmountVND: vnd, OccurredAt: at}, nil
}

// wholeVND reads "25000" and "25000.00". There is no smaller unit than one đồng.
func wholeVND(s string) (int64, error) {
	whole, fraction, _ := strings.Cut(s, ".")
	n, err := strconv.ParseInt(whole, 10, 64)
	if err != nil || n < 0 || strings.Trim(fraction, "0") != "" {
		return 0, errors.New("unreadable amount")
	}
	return n, nil
}
