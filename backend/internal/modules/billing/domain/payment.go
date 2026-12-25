package domain

import (
	"strings"
	"time"

	"github.com/google/uuid"
)

// TransferSource is how a transfer became known. Within one source every
// transfer has its own id. Ids of two sources say nothing about each other.
type TransferSource string

const (
	SourceWebhook TransferSource = "webhook"
	SourceAPI     TransferSource = "api"
)

// Transfer is one movement on the bank account, as the payment service reports it.
type Transfer struct {
	Provider string
	// ID is the provider's own id of the transfer, or a MadeUpID.
	ID     string
	Source TransferSource
	// SubAccount is the virtual account it went to, if any. Account is empty
	// when the report left open which account it was.
	Account, SubAccount string
	Incoming            bool
	AmountVND           int64
	Content             string
	// Reference is the bank's own code; empty when the bank gives none.
	Reference  string
	OccurredAt time.Time
	// Unreadable names what in the report could not be read, never its value;
	// those fields are empty. A report in doubt counts as incoming.
	Unreadable string
}

const madeUpID = "unread-"

// MadeUpID stands in for an id that could not be read. key must be the same
// each time the same report comes.
func MadeUpID(key string) string { return madeUpID + key }

// IsMadeUpID tells such an id from one the provider knows.
func IsMadeUpID(id string) bool { return strings.HasPrefix(id, madeUpID) }

// TransactionState says what the owner has to do with a transfer. What it gave
// is CreditsGranted: an overpaid order is credited and still needs attention.
type TransactionState string

const (
	TransactionCredited  TransactionState = "credited"
	TransactionAttention TransactionState = "attention"
	TransactionSettled   TransactionState = "settled"
	TransactionRefunded  TransactionState = "refunded"
	// TransactionDismissed: the owner closed it without credits, as a false
	// alarm or money that was not for credits.
	TransactionDismissed TransactionState = "dismissed"
)

// AttentionReason is why a transfer needs the owner.
type AttentionReason string

const (
	// AttentionShort: less than the price came.
	AttentionShort AttentionReason = "short"
	// AttentionExcess: more than the price came. The pack was credited.
	AttentionExcess AttentionReason = "excess"
	// AttentionNoOrder: the content holds no known order code.
	AttentionNoOrder        AttentionReason = "no_order"
	AttentionOldOrder       AttentionReason = "old_order"
	AttentionAccountDeleted AttentionReason = "account_deleted"
	// AttentionOtherAccount: the money for an order went to another account.
	AttentionOtherAccount AttentionReason = "other_account"
	// AttentionPossibleRepeat: it may be a transfer that is stored already.
	AttentionPossibleRepeat AttentionReason = "possible_repeat"
	// AttentionIDReused: the provider used its id before, for something else.
	AttentionIDReused AttentionReason = "id_reused"
	// AttentionUnreadable: a part of the report could not be read.
	AttentionUnreadable AttentionReason = "unreadable"
)

// BankTransaction is a received transfer and what became of it.
type BankTransaction struct {
	ID uuid.UUID
	Transfer
	OrderID *uuid.UUID
	Verdict
	CreatedAt time.Time
}

// Verdict is what a transfer gives, and why it needs attention, if it does.
type Verdict struct {
	Credits int
	Reason  AttentionReason
}

func (v Verdict) State() TransactionState {
	if v.Reason != "" {
		return TransactionAttention
	}
	return TransactionCredited
}

// Assess is the one place that says what received money buys. order is nil when
// no known code was found, and has no user when the account was deleted. The age
// of the order counts at the moment of the transfer, not of its report.
func Assess(order *Order, amountVND int64, occurredAt time.Time) Verdict {
	switch {
	case order == nil:
		return Verdict{Reason: AttentionNoOrder}
	case order.UserID == nil:
		return Verdict{Reason: AttentionAccountDeleted}
	case occurredAt.Sub(order.CreatedAt) > OrderMaxAge:
		return Verdict{Reason: AttentionOldOrder}
	case amountVND < order.PriceVND:
		return Verdict{Reason: AttentionShort}
	case amountVND > order.PriceVND:
		return Verdict{Credits: order.Credits, Reason: AttentionExcess}
	}
	return Verdict{Credits: order.Credits}
}

// Judge decides about a transfer that is not known yet. Whatever is in doubt
// gives no credits, and the owner looks at it. ours is false for a transfer to
// another account.
func Judge(order *Order, t Transfer, ours bool, match Match) Verdict {
	switch {
	case t.Unreadable != "":
		return Verdict{Reason: AttentionUnreadable}
	case !ours:
		return Verdict{Reason: AttentionOtherAccount}
	case match == MatchIDReused:
		return Verdict{Reason: AttentionIDReused}
	case match == MatchDoubtful:
		return Verdict{Reason: AttentionPossibleRepeat}
	}
	return Assess(order, t.AmountVND, t.OccurredAt)
}

// Attention is what the owner is told about a transfer. The content of the
// transfer is left out: it can name people.
type Attention struct {
	TransactionID uuid.UUID
	// ProviderID is the transfer's id at the payment service, or a MadeUpID.
	ProviderID string
	AmountVND  int64 // 0 when it could not be read
	Reason     AttentionReason
	OrderCode  string // empty when there is no order
	OccurredAt time.Time
}

// budgetSteps are the percentages of the total budget the owner is told about.
var budgetSteps = []int{50, 80}

// BudgetStep is the highest step a month has reached: 0, 50, 80 or 100. It is
// 100 as soon as no request fits any more, which is just before the limit.
func (s Spend) BudgetStep(limit Spend) int {
	if limit.Total <= 0 {
		return 0
	}
	if !s.Fits(KindPaid.Cost(ReserveMicros), limit) {
		return 100
	}
	reached := 0
	for _, step := range budgetSteps {
		if s.Total*100 >= limit.Total*int64(step) {
			reached = step
		}
	}
	return reached
}

// BudgetAlert is what the owner is told about the month's AI cost.
type BudgetAlert struct {
	Step        int
	Month       time.Time
	Used, Limit int64 // micro-USD
	ResumesAt   time.Time
}
