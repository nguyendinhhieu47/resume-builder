package domain

import (
	"crypto/rand"
	"math/big"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const (
	// OrderWait is how long the order page waits for the money, and how long an
	// untouched order is used again.
	OrderWait = 30 * time.Minute
	// OrderMaxAge is how long money for an order still buys its pack. Later the
	// prices may have changed.
	OrderMaxAge = 30 * 24 * time.Hour
	// MaxOrdersPerDay is how many orders one account can open in a Vietnam day.
	MaxOrdersPerDay = 20
)

const (
	CodeSalesClosed   = "SALES_CLOSED"
	CodePackUnknown   = "PACK_UNKNOWN"
	CodeTooManyOrders = "TOO_MANY_ORDERS"
	CodeOrderNotFound = "ORDER_NOT_FOUND"
)

// An order code is what people write into their transfer: the prefix and eight
// characters that cannot be mistaken for each other.
const (
	codePrefix  = "EZCV"
	codeLetters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
	codeLength  = 8
)

func NewOrderCode() string {
	code := []byte(codePrefix)
	for range codeLength {
		// It fails only when the system has no randomness, and then crashes.
		n, _ := rand.Int(rand.Reader, big.NewInt(int64(len(codeLetters))))
		code = append(code, codeLetters[n.Int64()])
	}
	return string(code)
}

// FindOrderCodes lists everything in the content of a transfer that could be an
// order code, in its order. Banks change the case, move spaces and add text of
// their own, so more than the real one can come out.
func FindOrderCodes(content string) []string {
	text := strings.ToUpper(strings.Map(func(r rune) rune {
		if unicode.IsSpace(r) {
			return -1
		}
		return r
	}, content))
	var codes []string
	const size = len(codePrefix) + codeLength
	for i := 0; i+size <= len(text); i++ {
		code := text[i : i+size]
		if strings.HasPrefix(code, codePrefix) && strings.Trim(code[len(codePrefix):], codeLetters) == "" {
			codes = append(codes, code)
		}
	}
	return codes
}

// Order is one purchase of a pack. It keeps the price and credits it was made
// with, and outlives its user, for the books.
type Order struct {
	ID        uuid.UUID
	UserID    *uuid.UUID
	Code      string
	Pack      PackID
	PriceVND  int64
	Credits   int
	CreatedAt time.Time
	PaidAt    *time.Time
}

type OrderState string

const (
	OrderWaiting OrderState = "waiting"
	OrderPaid    OrderState = "paid"
	// OrderShort means that money came but no transfer paid for the pack.
	OrderShort   OrderState = "short"
	OrderExpired OrderState = "expired"
)

// Received is what all transfers for an order brought together.
type Received struct {
	// VND is without the money that was paid back, which is RefundedVND.
	VND, RefundedVND int64
	// Credits is all that the buyer got; RefundedCredits the part of it that came
	// from money that was paid back.
	Credits, RefundedCredits int
}

func (o Order) ExpiresAt() time.Time { return o.CreatedAt.Add(OrderWait) }

// Progress is what the order page shows, and how much money is missing.
func (o Order) Progress(received Received, now time.Time) (OrderState, int64) {
	missing := max(o.PriceVND-received.VND, 0)
	switch {
	case o.PaidAt != nil || received.Credits > 0:
		return OrderPaid, 0
	case received.VND > 0:
		return OrderShort, missing
	case !now.Before(o.ExpiresAt()):
		return OrderExpired, missing
	}
	return OrderWaiting, missing
}

// DonationText is what the transfer of a donation says.
const DonationText = "Ung ho EzCV"

// BankAccount is where buyers send their money, or others a donation.
type BankAccount struct {
	Bank, Number, Holder string
}

// Receives reports whether a transfer went to this account. Some banks need a
// virtual account number, which SePay names next to the main one.
func (a BankAccount) Receives(t Transfer) bool {
	return a.Number != "" && (strings.EqualFold(a.Number, t.Account) || strings.EqualFold(a.Number, t.SubAccount))
}

// QRImageURL is the picture that fills in the whole transfer in a banking app.
// With an amount of 0 the sender types it.
func (a BankAccount) QRImageURL(amountVND int64, text string) string {
	query := url.Values{
		"acc":      {a.Number},
		"bank":     {a.Bank},
		"des":      {text},
		"template": {"qronly"},
	}
	if amountVND > 0 {
		query.Set("amount", strconv.FormatInt(amountVND, 10))
	}
	return "https://vietqr.app/img?" + query.Encode()
}

// SalesClosed refuses an order. resumesAt is nil when nobody knows.
func SalesClosed(resumesAt *time.Time) *errs.Error {
	e := errs.Unavailable(CodeSalesClosed, "Credits are not on sale at the moment")
	if resumesAt != nil {
		e.Meta = map[string]any{"resumesAt": *resumesAt}
	}
	return e
}
