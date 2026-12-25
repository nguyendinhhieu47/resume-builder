// Package sepay talks to SePay, which watches the owner's bank account: it
// reports each transfer to a webhook and lists them on request.
// Documentation: https://developer.sepay.vn
package sepay

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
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

var webhookNames = fieldNames{
	id: "id", account: "accountNumber", subAccount: "subAccount", amount: "transferAmount",
	time: "transactionDate", content: "content", reference: "referenceCode",
}

// Read checks the signature over the body as it was sent; Unauthorized is its
// only error. A signed body is genuine, so whatever it lacks is named in
// Unreadable: there may be money behind it.
func (w *Webhook) Read(header http.Header, body []byte) (domain.Transfer, error) {
	if !w.signed(header.Get("X-SePay-Signature"), header.Get("X-SePay-Timestamp"), body) {
		return domain.Transfer{}, errs.Unauthorized("INVALID_SIGNATURE", "Invalid or missing signature")
	}
	f := newFields(body)
	t := f.transfer(webhookNames)
	t.Source = domain.SourceWebhook
	switch direction, _ := f.text("transferType"); direction {
	case "in":
		t.Incoming = true
	case "out":
	default:
		t.Incoming = true
		f.fail("transferType")
	}
	if t.ID == "" {
		// A repeated delivery has the same body.
		sum := sha256.Sum256(body)
		t.ID = domain.MadeUpID(hex.EncodeToString(sum[:16]))
	}
	t.Unreadable = strings.Join(f.bad, ", ")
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
