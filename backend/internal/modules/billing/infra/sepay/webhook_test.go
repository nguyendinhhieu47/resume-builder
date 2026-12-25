package sepay

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const (
	secret = "whsec_test"
	// The example of the documentation, with an order code of ours.
	example = `{
  "id": 92704,
  "gateway": "Vietcombank",
  "transactionDate": "2024-07-02 11:08:33",
  "accountNumber": "1017588888",
  "subAccount": null,
  "code": null,
  "content": "EZCV7K2M9PQR chuyen tien",
  "transferType": "in",
  "description": "NGUYEN VAN A chuyen tien",
  "transferAmount": 25000,
  "accumulated": 105000000,
  "referenceCode": "FT24012345678"
}`
)

var now = time.Date(2024, 7, 2, 4, 9, 0, 0, time.UTC)

func signed(key string, at time.Time, body string) http.Header {
	timestamp := strconv.FormatInt(at.Unix(), 10)
	mac := hmac.New(sha256.New, []byte(key))
	mac.Write([]byte(timestamp + "." + body))
	h := http.Header{}
	h.Set("X-SePay-Signature", "sha256="+hex.EncodeToString(mac.Sum(nil)))
	h.Set("X-SePay-Timestamp", timestamp)
	return h
}

func webhook() *Webhook {
	w := NewWebhook(secret)
	w.now = func() time.Time { return now }
	return w
}

func TestWebhook_ReadsATransfer(t *testing.T) {
	want := domain.Transfer{
		Provider: "sepay", ID: "92704", Source: domain.SourceWebhook, Account: "1017588888", Incoming: true, AmountVND: 25_000,
		Content: "EZCV7K2M9PQR chuyen tien", Reference: "FT24012345678", OccurredAt: time.Date(2024, 7, 2, 4, 8, 33, 0, time.UTC),
	}
	got, err := webhook().Read(signed(secret, now, example), []byte(example))
	if err != nil || got != want {
		t.Fatalf("Read = %+v, %v, want %+v", got, err, want)
	}

	body := strings.NewReplacer(`"subAccount": null`, `"subAccount": "VA1"`, `"in"`, `"out"`, `"FT24012345678"`, `null`).Replace(example)
	got, err = webhook().Read(signed(secret, now, body), []byte(body))
	if err != nil || got.SubAccount != "VA1" || got.Incoming || got.Reference != "" {
		t.Fatalf("Read = %+v, %v", got, err)
	}
}

func TestWebhook_Signature(t *testing.T) {
	good := signed(secret, now, example)
	without := func(name string) http.Header {
		h := good.Clone()
		h.Del(name)
		return h
	}
	with := func(name, value string) http.Header {
		h := good.Clone()
		h.Set(name, value)
		return h
	}
	signature := good.Get("X-SePay-Signature")
	for name, tc := range map[string]struct {
		header http.Header
		body   string
		ok     bool
	}{
		"valid":                  {good, example, true},
		"a day old":              {signed(secret, now.Add(-24*time.Hour), example), example, true},
		"more than a day old":    {signed(secret, now.Add(-24*time.Hour-time.Second), example), example, false},
		"5 minutes ahead":        {signed(secret, now.Add(5*time.Minute), example), example, true},
		"further ahead":          {signed(secret, now.Add(5*time.Minute+time.Second), example), example, false},
		"another secret":         {signed("other", now, example), example, false},
		"no secret":              {signed("", now, example), example, false},
		"body changed":           {good, strings.Replace(example, "25000", "99000", 1), false},
		"body reformatted":       {good, strings.ReplaceAll(example, "\n", ""), false},
		"no signature":           {without("X-SePay-Signature"), example, false},
		"no timestamp":           {without("X-SePay-Timestamp"), example, false},
		"another timestamp":      {with("X-SePay-Timestamp", strconv.FormatInt(now.Unix()+1, 10)), example, false},
		"timestamp not a number": {with("X-SePay-Timestamp", "now"), example, false},
		"huge timestamp":         {signed(secret, time.Unix(1<<62, 0), example), example, false},
		"no prefix":              {with("X-SePay-Signature", strings.TrimPrefix(signature, "sha256=")), example, false},
		"not hex":                {with("X-SePay-Signature", "sha256=zz"), example, false},
		"cut short":              {with("X-SePay-Signature", signature[:20]), example, false},
		"empty":                  {with("X-SePay-Signature", "sha256="), example, false},
	} {
		_, err := webhook().Read(tc.header, []byte(tc.body))
		if tc.ok != (err == nil) || (!tc.ok && !errs.IsKind(err, errs.KindUnauthorized)) {
			t.Errorf("%s: %v", name, err)
		}
	}
	if _, err := NewWebhook("").Read(signed("", time.Now(), example), []byte(example)); !errs.IsKind(err, errs.KindUnauthorized) {
		t.Errorf("without a configured secret: %v", err)
	}
}

func TestWebhook_SignedButUnreadable(t *testing.T) {
	for name, body := range map[string]string{
		"not JSON":        `id=1`,
		"empty":           ``,
		"no id":           strings.Replace(example, `"id": 92704,`, ``, 1),
		"id not a number": strings.Replace(example, `92704`, `"abc"`, 1),
		"no amount":       strings.Replace(example, `"transferAmount": 25000,`, ``, 1),
		"part of a dong":  strings.Replace(example, `25000`, `25000.5`, 1),
		"huge amount":     strings.Replace(example, `25000`, `99999999999999999999`, 1),
		"no direction":    strings.Replace(example, `"in"`, `""`, 1),
		"no account":      strings.Replace(example, `"1017588888"`, `""`, 1),
		"no time":         strings.Replace(example, `2024-07-02 11:08:33`, `yesterday`, 1),
	} {
		_, err := webhook().Read(signed(secret, now, body), []byte(body))
		if !errs.IsKind(err, errs.KindValidation) || strings.Contains(err.Error(), "chuyen tien") {
			t.Errorf("%s: %v", name, err)
		}
	}
}
