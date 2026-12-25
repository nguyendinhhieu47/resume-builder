package domain

import (
	"context"
	"time"

	"github.com/google/uuid"
)

// What the owner does by hand, and reads about the books.

// AccountFinder finds the registered account of an email address.
type AccountFinder interface {
	// ByEmail is false when there is no such account.
	ByEmail(ctx context.Context, email string) (uuid.UUID, bool, error)
}

// Unmatched is a transfer that waits for the owner.
type Unmatched struct {
	ID         uuid.UUID
	OccurredAt time.Time
	AmountVND  int64 // 0 when it could not be read
	Reason     AttentionReason
	OrderCode  string // empty when there is no order
	// UserID is whose order it is; nil without an order or an account.
	UserID *uuid.UUID
	// Credits is what this transfer gave, OtherCredits what the other
	// transfers of its order gave.
	Credits, OtherCredits int
	// Content can name people: it is for the owner's eyes and never for a log.
	Content string
}

// HeldTransfer is a stored transfer, locked so that the owner can close it.
type HeldTransfer struct {
	State     TransactionState
	AmountVND int64
	Credits   int
	OrderID   *uuid.UUID
}

// Recipient is an account that got credits for a transfer.
type Recipient struct {
	UserID  uuid.UUID
	Credits int
}

// MonthReport is what the tables say about one Vietnam month.
type MonthReport struct {
	Month time.Time
	// Money and the credits it bought, by the bank's time. Refunded transfers
	// are only in Refunded; what may be a second report of the same money is
	// only in Doubtful.
	Received                     int
	ReceivedVND                  int64
	Refunded                     int
	RefundedVND                  int64
	Doubtful                     int
	DoubtfulVND                  int64
	Sold                         int
	UsedFree, UsedPaid, Returned int
	CostMicros, CreditCostMicros int64 // CreditCost: of the requests that take a credit
	AverageCostMicros            int64 // CreditCost per spent credit; 0 when none was spent
}

// AdminRepository is what the owner's commands need of the books.
type AdminRepository interface {
	// Unmatched lists the transfers that need attention, newest last.
	Unmatched(ctx context.Context) ([]Unmatched, error)
	// Hold locks a transfer until the transaction ends. NotFound when there is none.
	Hold(ctx context.Context, id uuid.UUID) (HeldTransfer, error)
	// Close gives a held transfer its last state, adds to what it gave, and
	// keeps the owner's note.
	Close(ctx context.Context, id uuid.UUID, state TransactionState, addCredits int, note string) error
	// Recipients lists who got credits for a transfer, ordered by user id.
	Recipients(ctx context.Context, transactionID uuid.UUID) ([]Recipient, error)
	// Given reports whether this very gift, without a transfer, was made since
	// a moment.
	Given(ctx context.Context, userID uuid.UUID, credits int, note string, since time.Time) (bool, error)
	// Report sums up a month; from and to are the moments it starts and ends.
	Report(ctx context.Context, month, from, to time.Time) (MonthReport, error)
}
