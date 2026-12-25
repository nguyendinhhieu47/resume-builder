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

// It is genuine, so everything readable is kept and the rest is named.
func TestWebhook_SignedButUnreadable(t *testing.T) {
	full, err := webhook().Read(signed(secret, now, example), []byte(example))
	if err != nil {
		t.Fatal(err)
	}
	for name, tc := range map[string]struct {
		old, new   string
		unreadable string
		change     func(*domain.Transfer)
	}{
		"no id":              {`"id": 92704,`, ``, "id", func(t *domain.Transfer) { t.ID = "" }},
		"id not a number":    {`92704`, `"abc"`, "id", func(t *domain.Transfer) { t.ID = "" }},
		"no amount":          {`"transferAmount": 25000,`, ``, "transferAmount", func(t *domain.Transfer) { t.AmountVND = 0 }},
		"part of a dong":     {`25000`, `25000.5`, "transferAmount", func(t *domain.Transfer) { t.AmountVND = 0 }},
		"huge amount":        {`25000`, `99999999999999999999`, "transferAmount", func(t *domain.Transfer) { t.AmountVND = 0 }},
		"amount is a list":   {`25000`, `[1]`, "transferAmount", func(t *domain.Transfer) { t.AmountVND = 0 }},
		"no direction":       {`"in"`, `""`, "transferType", func(*domain.Transfer) {}},
		"unknown direction":  {`"in"`, `7`, "transferType", func(*domain.Transfer) {}},
		"no account":         {`"1017588888"`, `""`, "accountNumber", func(t *domain.Transfer) { t.Account = "" }},
		"account a number":   {`"1017588888"`, `1017588888`, "accountNumber", func(t *domain.Transfer) { t.Account = "" }},
		"bad sub account":    {`"subAccount": null`, `"subAccount": 7`, "subAccount", func(t *domain.Transfer) { t.Account = "" }},
		"bad content":        {`"EZCV7K2M9PQR chuyen tien"`, `{"a": "chuyen tien"}`, "content", func(t *domain.Transfer) { t.Account, t.Content = "", "" }},
		"bad reference":      {`"FT24012345678"`, `7`, "referenceCode", func(t *domain.Transfer) { t.Reference = "" }},
		"no time":            {`2024-07-02 11:08:33`, `yesterday`, "transactionDate", func(t *domain.Transfer) { t.OccurredAt = time.Time{} }},
		"amount and no time": {`"transferAmount": 25000`, `"transactionDate": ""`, "transferAmount, transactionDate", func(t *domain.Transfer) { t.AmountVND, t.OccurredAt = 0, time.Time{} }},
	} {
		body := strings.Replace(example, tc.old, tc.new, 1)
		want := full
		tc.change(&want)
		want.Unreadable = tc.unreadable
		var ids []string
		for range 2 {
			got, err := webhook().Read(signed(secret, now, body), []byte(body))
			if err != nil {
				t.Fatalf("%s: %v", name, err)
			}
			ids = append(ids, got.ID)
			if want.ID == "" && domain.IsMadeUpID(got.ID) {
				got.ID = ""
			}
			if got != want {
				t.Errorf("%s: %+v, want %+v", name, got, want)
			}
		}
		if ids[0] != ids[1] {
			t.Errorf("%s: a repeated report has another id", name)
		}
	}
	made := map[string]bool{}
	for _, body := range []string{``, `id=1`, `null`, `[]`, `{}`} {
		got, err := webhook().Read(signed(secret, now, body), []byte(body))
		if err != nil || !got.Incoming || !domain.IsMadeUpID(got.ID) || got.Account != "" || got.Unreadable == "" || made[got.ID] {
			t.Errorf("%q: %+v, %v", body, got, err)
		}
		made[got.ID] = true
	}
	out := strings.NewReplacer(`"in"`, `"out"`, `25000`, `"?"`).Replace(example)
	if got, err := webhook().Read(signed(secret, now, out), []byte(out)); err != nil || got.Incoming {
		t.Errorf("outgoing: %+v, %v", got, err)
	}
}
