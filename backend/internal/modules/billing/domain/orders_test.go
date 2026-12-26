package domain

import (
	"net/url"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestFindOrderCodes(t *testing.T) {
	const code = "EZCV7K2M9PQR"
	for _, content := range []string{
		"EZCV7K2M9PQR",
		"ezcv 7k2m 9pqr",
		"CT DEN:123 EZCV7K2M9PQR-CHUYEN TIEN",
		"EZCV7K2M9PQRchuyentien",
		"E Z C V\t7K2M\n9PQR",
		"EZCVEZCV7K2M9PQR",
		"EZCV123 EZCV7K2M9PQR",
		"chuyển tiền ezcv7k2m9pqr cảm ơn",
	} {
		if got := FindOrderCodes(content); !slices.Contains(got, code) {
			t.Errorf("%q: found %v", content, got)
		}
	}
	for _, content := range []string{"", "EZCV", "EZCV123", "EZCV7K2M9PQ", "EZCV 0000 0000", "EZC7K2M9PQR", "chuyen tien"} {
		if got := FindOrderCodes(content); len(got) != 0 {
			t.Errorf("%q: found %v, want none", content, got)
		}
	}
	if got := FindOrderCodes("EZCVAAAABBBB tra tien EZCV7K2M9PQR"); !slices.Equal(got, []string{"EZCVAAAABBBB", code}) {
		t.Errorf("two codes: %v", got)
	}
}

func TestNewOrderCode(t *testing.T) {
	seen := map[string]bool{}
	letters := map[rune]bool{}
	for range 2000 {
		code := NewOrderCode()
		if got := FindOrderCodes("ck " + strings.ToLower(code) + " tks"); len(code) != 12 || !slices.Contains(got, code) {
			t.Fatalf("code %q is not found again: %v", code, got)
		}
		if seen[code] {
			t.Fatalf("%q came twice", code)
		}
		seen[code] = true
		for _, r := range code[4:] {
			letters[r] = true
		}
	}
	if len(letters) != len("ABCDEFGHJKMNPQRSTUVWXYZ23456789") {
		t.Errorf("only %d different characters are used", len(letters))
	}
}

func TestOrderProgress(t *testing.T) {
	made := time.Date(2026, 12, 25, 3, 0, 0, 0, time.UTC)
	order := Order{PriceVND: 25_000, Credits: 30, CreatedAt: made}
	paid := order
	paid.PaidAt = &made
	for name, tc := range map[string]struct {
		order    Order
		received Received
		after    time.Duration
		state    OrderState
		missing  int64
	}{
		"new":                       {order, Received{}, 0, OrderWaiting, 25_000},
		"last moment":               {order, Received{}, 30*time.Minute - time.Second, OrderWaiting, 25_000},
		"too late":                  {order, Received{}, 30 * time.Minute, OrderExpired, 25_000},
		"part of it":                {order, Received{VND: 10_000}, 0, OrderShort, 15_000},
		"part of it, late":          {order, Received{VND: 10_000}, time.Hour, OrderShort, 15_000},
		"two parts that make it up": {order, Received{VND: 30_000}, 0, OrderShort, 0},
		"paid":                      {paid, Received{VND: 25_000, Credits: 30}, time.Hour, OrderPaid, 0},
		"paid and a small extra":    {paid, Received{VND: 26_000, Credits: 30}, time.Hour, OrderPaid, 0},
		"given by the owner":        {order, Received{VND: 10_000, Credits: 30}, 0, OrderPaid, 0},
	} {
		state, missing := tc.order.Progress(tc.received, made.Add(tc.after))
		if state != tc.state || missing != tc.missing {
			t.Errorf("%s: %s missing %d, want %s missing %d", name, state, missing, tc.state, tc.missing)
		}
	}
}

func TestAssess(t *testing.T) {
	made := time.Date(2026, 12, 25, 3, 0, 0, 0, time.UTC)
	user := uuid.New()
	order := &Order{UserID: &user, PriceVND: 25_000, Credits: 30, CreatedAt: made}
	orphan := &Order{PriceVND: 25_000, Credits: 30, CreatedAt: made}
	for name, tc := range map[string]struct {
		order  *Order
		amount int64
		after  time.Duration
		want   Verdict
	}{
		"exact":                {order, 25_000, time.Minute, Verdict{Credits: 30}},
		"late":                 {order, 25_000, 29 * 24 * time.Hour, Verdict{Credits: 30}},
		"on the last day":      {order, 25_000, 30 * 24 * time.Hour, Verdict{Credits: 30}},
		"more":                 {order, 25_001, 0, Verdict{Credits: 30, Reason: AttentionExcess}},
		"less":                 {order, 24_999, 0, Verdict{Reason: AttentionShort}},
		"too old":              {order, 25_000, 30*24*time.Hour + time.Second, Verdict{Reason: AttentionOldOrder}},
		"no code":              {nil, 25_000, 0, Verdict{Reason: AttentionNoOrder}},
		"account deleted":      {orphan, 25_000, 0, Verdict{Reason: AttentionAccountDeleted}},
		"deleted and too old":  {orphan, 1, 31 * 24 * time.Hour, Verdict{Reason: AttentionAccountDeleted}},
		"clock slightly early": {order, 25_000, -time.Minute, Verdict{Credits: 30}},
	} {
		if got := Assess(tc.order, tc.amount, made.Add(tc.after)); got != tc.want {
			t.Errorf("%s: %+v, want %+v", name, got, tc.want)
		}
	}
}

func TestQRImageURL(t *testing.T) {
	raw := BankAccount{Bank: "MB Bank&x=1", Number: "0123 456", Holder: "NGUYEN VAN A"}.QRImageURL(25_000, "EZCV7K2M9PQR")
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.Host != "vietqr.app" || u.Path != "/img" {
		t.Fatalf("url = %s, %v", raw, err)
	}
	want := url.Values{"acc": {"0123 456"}, "bank": {"MB Bank&x=1"}, "amount": {"25000"}, "des": {"EZCV7K2M9PQR"}, "template": {"qronly"}}
	if got := u.Query(); got.Encode() != want.Encode() {
		t.Fatalf("query = %v, want %v", got, want)
	}
}

func TestQRImageURL_WithoutAmount(t *testing.T) {
	u, err := url.Parse(BankAccount{Bank: "MBBank", Number: "0123456789"}.QRImageURL(0, DonationText))
	if err != nil {
		t.Fatal(err)
	}
	want := url.Values{"acc": {"0123456789"}, "bank": {"MBBank"}, "des": {"Ung ho EzCV"}, "template": {"qronly"}}
	if got := u.Query(); got.Encode() != want.Encode() {
		t.Fatalf("query = %v, want %v", got, want)
	}
}

func TestTransferTo(t *testing.T) {
	account := BankAccount{Number: "VCB0011ABC004"}
	for name, tc := range map[string]struct {
		transfer Transfer
		want     bool
	}{
		"main account":    {Transfer{Account: "VCB0011ABC004"}, true},
		"virtual account": {Transfer{Account: "0071000888888", SubAccount: "vcb0011abc004"}, true},
		"another":         {Transfer{Account: "0071000888888", SubAccount: "OTHER"}, false},
		"none":            {Transfer{}, false},
	} {
		if got := account.Receives(tc.transfer); got != tc.want {
			t.Errorf("%s: %v", name, got)
		}
	}
	if (BankAccount{}).Receives(Transfer{}) {
		t.Error("no configured account receives nothing")
	}
}

func TestBudgetStep(t *testing.T) {
	const reserve = ReserveMicros
	limit := Spend{Total: 100 * reserve}
	for total, want := range map[int64]int{
		0: 0, 50*reserve - 1: 0, 50 * reserve: 50, 80*reserve - 1: 50, 80 * reserve: 80, 99 * reserve: 80,
		// From here on no request fits any more, so the month is over.
		99*reserve + 1: 100, 100 * reserve: 100, 200 * reserve: 100,
	} {
		if got := (Spend{Total: total}).BudgetStep(limit); got != want {
			t.Errorf("%d of %d: step %d, want %d", total, limit.Total, got, want)
		}
	}
	if got := (Spend{}).BudgetStep(Spend{}); got != 0 {
		t.Errorf("no budget at all: %d", got)
	}
}
