package domain

import (
	"context"
	"time"

	"github.com/google/uuid"
)

// Lock order
//
// Every transaction of this module takes its row locks in this order, and
// leaves out what it does not need:
//
//  0. the advisory lock on received transfers: one is taken in at a time
//  1. bank_transactions (insert, UPDATE or FOR UPDATE)
//  2. users (FOR KEY SHARE), then credit_accounts (FOR UPDATE): LockAccount
//  3. credit_orders (insert, or MarkPaid): find the user of an order with a
//     plain read, since only step 2 may lock before it
//  4. ai_requests
//  5. trial_addresses, then the counter of grants per IP address
//  6. ai_budget_months
//
// users comes before everything that refers to a user, because deleting an
// account locks the users row first and then reaches the rows of 2, 3 and 4.
// credit_entries refer to users too, so an entry is only written after
// LockAccount. The month is one row for everybody: it comes last, right before
// the commit. A transaction handles one user, one request and one transfer at
// most. The exception is a refund of a transfer that gave credits to more than
// one account: it locks them in the order of their user ids.

// AccountStatus is what billing knows about a user.
type AccountStatus struct {
	Registered, EmailConfirmed bool
	Email                      string
}

// Accounts tells who a user is. An unknown user is not registered.
type Accounts interface {
	Status(ctx context.Context, userID uuid.UUID) (AccountStatus, error)
}

// CreditRepository keeps balances, their history and the remembered addresses.
type CreditRepository interface {
	// Account reads without a lock; an empty account when there is none yet.
	Account(ctx context.Context, userID uuid.UUID) (CreditAccount, error)
	// LockAccount creates the account when needed and locks it until the
	// transaction ends. NotFound when the user no longer exists.
	LockAccount(ctx context.Context, userID uuid.UUID) (CreditAccount, error)
	// AddEntry changes the balance and writes the history in one statement. It
	// fails when the balance would go below zero. Call LockAccount first.
	AddEntry(ctx context.Context, e Entry) error
	// DecideTrial records that the free credits were given, or refused for good.
	DecideTrial(ctx context.Context, userID uuid.UUID, at time.Time) error
	// HadTrial is whether this account itself was given the free credits.
	HadTrial(ctx context.Context, userID uuid.UUID) (bool, error)
	// ClaimTrialAddress remembers an address; false when it was used before.
	ClaimTrialAddress(ctx context.Context, addressHash string, at time.Time) (bool, error)
	// History lists rows older than the row before, newest first; 0 means from
	// the start. A return is not a row of its own: see HistoryItem.Returned.
	History(ctx context.Context, userID uuid.UUID, before int64, limit int) ([]HistoryItem, error)
}

// RequestRepository keeps the requests to EzCV AI.
type RequestRepository interface {
	Create(ctx context.Context, r AIRequest) error
	// Get reads without a lock. NotFound when there is no such request.
	Get(ctx context.Context, id uuid.UUID) (AIRequest, error)
	Lock(ctx context.Context, id uuid.UUID) (AIRequest, error)
	Finish(ctx context.Context, id uuid.UUID, state RequestState, usage Usage, at time.Time) error
	// CountReturnedOrHeld counts a user's requests whose credit was returned
	// since a moment although they cost something, and those that run now.
	CountReturnedOrHeld(ctx context.Context, userID uuid.UUID, since time.Time) (int, error)
	// Stale lists held requests created before a moment, oldest first, of one
	// user or, with nil, of everybody.
	Stale(ctx context.Context, userID *uuid.UUID, before time.Time, limit int) ([]uuid.UUID, error)
}

// BudgetRepository keeps what the AI cost per month.
type BudgetRepository interface {
	Month(ctx context.Context, month time.Time) (Spend, error)
	// Reserve adds to the month if that Fits within limit, and gives the new
	// sum; false otherwise.
	Reserve(ctx context.Context, month time.Time, add, limit Spend) (Spend, bool, error)
	// Adjust changes what a month has cost. It stops at zero.
	Adjust(ctx context.Context, month time.Time, by Spend) error
	// AlertedStep is the highest BudgetStep of this total limit the owner was
	// told about; 0 for none, and for a month told about with another limit.
	AlertedStep(ctx context.Context, month time.Time, limit int64) (int, error)
	// SetAlertedStep never lowers the step of the same limit.
	SetAlertedStep(ctx context.Context, month time.Time, limit int64, step int) error
}

// OrderRepository keeps the orders.
type OrderRepository interface {
	// Create needs LockAccount first.
	Create(ctx context.Context, o Order) error
	// Reusable finds the user's newest order for a pack created after a moment
	// that no money has come for; false when there is none.
	Reusable(ctx context.Context, userID uuid.UUID, pack PackID, after time.Time) (Order, bool, error)
	CountSince(ctx context.Context, userID uuid.UUID, since time.Time) (int, error)
	// Get is NotFound for an order of somebody else too.
	Get(ctx context.Context, userID, id uuid.UUID) (Order, Received, error)
	// ByCodes reads without a lock, in no particular order.
	ByCodes(ctx context.Context, codes []string) ([]Order, error)
	// MarkPaid locks the order. The first payment sets the time.
	MarkPaid(ctx context.Context, id uuid.UUID, at time.Time) error
}

// TransactionRepository keeps the received transfers.
type TransactionRepository interface {
	// Related lists the stored transfers that Compare needs for t. Until the
	// transaction ends, no other one gets past this call.
	Related(ctx context.Context, t Transfer, orderID *uuid.UUID) ([]StoredTransfer, error)
	// SetCounterpart records how the other source reported a stored transfer.
	SetCounterpart(ctx context.Context, id uuid.UUID, other Transfer) error
	// Add stores a transfer as needing attention, until Decide. Call Related first.
	Add(ctx context.Context, t BankTransaction) error
	Decide(ctx context.Context, id uuid.UUID, v Verdict) error
	// Unnotified lists what needs attention and was not mailed, oldest first.
	Unnotified(ctx context.Context, limit int) ([]Attention, error)
	MarkNotified(ctx context.Context, id uuid.UUID, at time.Time) error
}

// TransferList asks the payment service itself which transfers there were.
type TransferList interface {
	// Since lists the transfers on all accounts from a moment on. One that could
	// not be read is in the list and says so in Unreadable. With an error the
	// list may hold a part of the transfers, which are good to use.
	Since(ctx context.Context, from time.Time) ([]Transfer, error)
}

// OwnerNotifier sends mail to the owner's support address.
type OwnerNotifier interface {
	// Enabled is false when there is no way to send mail or nobody to send it to.
	Enabled() bool
	SendAttention(ctx context.Context, a Attention) error
	SendBudgetAlert(ctx context.Context, a BudgetAlert) error
}

// AddressHasher makes a key that cannot be turned back into the address.
type AddressHasher interface {
	Hash(address string) string
}

// GrantCounter counts the free credits given per IP address and Vietnam day. It
// takes part in the caller's transaction, so a rollback takes the count back.
type GrantCounter interface {
	Add(ctx context.Context, ip string, at time.Time) (int, error)
}
