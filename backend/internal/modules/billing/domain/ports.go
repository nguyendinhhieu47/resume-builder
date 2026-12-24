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
//  1. bank_transactions (insert or FOR UPDATE)
//  2. users (FOR KEY SHARE), then credit_accounts (FOR UPDATE): LockAccount
//  3. credit_orders
//  4. ai_requests
//  5. trial_addresses, then the counter of grants per IP address
//  6. ai_budget_months
//
// users comes before everything that refers to a user, because deleting an
// account locks the users row first and then reaches the rows of 2, 3 and 4.
// credit_entries refer to users too, so an entry is only written after
// LockAccount. The month is one row for everybody: it comes last, right before
// the commit. A transaction handles one user and one request at most.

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
	// CountReturnedOrHeld counts a user's credits that were returned since a
	// moment or are held now.
	CountReturnedOrHeld(ctx context.Context, userID uuid.UUID, since time.Time) (int, error)
	// Stale lists held requests created before a moment, oldest first, of one
	// user or, with nil, of everybody.
	Stale(ctx context.Context, userID *uuid.UUID, before time.Time, limit int) ([]uuid.UUID, error)
}

// BudgetRepository keeps what the AI cost per month.
type BudgetRepository interface {
	Month(ctx context.Context, month time.Time) (Spend, error)
	// Reserve adds to the month if that Fits within limit; false otherwise.
	Reserve(ctx context.Context, month time.Time, add, limit Spend) (bool, error)
	// Adjust changes what a month has cost. It stops at zero.
	Adjust(ctx context.Context, month time.Time, by Spend) error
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
