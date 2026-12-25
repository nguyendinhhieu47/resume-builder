// Package domain holds the rules of prepaid AI credits: who may use EzCV AI,
// which credit a request takes, and how much the owner's AI key may cost.
package domain

import (
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const (
	// FreeCredits is given once per mailbox, when the address is confirmed.
	FreeCredits = 3
	// MaxGrantsPerIP is how many accounts a day get free credits from one IP address.
	MaxGrantsPerIP = 3
	// MaxReturnsPerDay is how many credits come back to one account in a day
	// before EzCV AI pauses for it: starting and stopping costs the owner money.
	// A request that cost nothing does not count, so that an outage of the AI
	// service locks nobody out. Running requests count, since each of them may
	// still come back.
	MaxReturnsPerDay = 10
	// ReserveMicros is the most one request may cost, counted while it runs.
	// Money the AI costs is in micro-USD: 1 USD is 1,000,000.
	ReserveMicros int64 = 20_000
	// StaleAfter is when a request nobody settled counts as lost.
	StaleAfter = 15 * time.Minute
)

const (
	CodeRegistrationRequired = "REGISTRATION_REQUIRED"
	CodeEmailNotVerified     = "EMAIL_NOT_VERIFIED"
	CodeNotConfigured        = "AI_NOT_CONFIGURED"
	CodePausedToday          = "AI_PAUSED_TODAY"
	CodeBudgetReached        = "AI_BUDGET_REACHED"
	CodeCreditsExhausted     = "CREDITS_EXHAUSTED"
	// CodeBusy is Hold's alone: nothing stands in the way, trying again helps.
	CodeBusy = "AI_BUSY"
)

// Feature is what a request to EzCV AI was for.
type Feature string

const (
	FeatureChat   Feature = "chat"
	FeatureAssist Feature = "assist"
	FeatureReview Feature = "review"
)

// Kind is the credit a request takes.
type Kind string

const (
	KindFree Kind = "free"
	KindPaid Kind = "paid"
	// KindUnlimited takes none: a self-hosted copy without credits.
	KindUnlimited Kind = "unlimited"
)

// Cost is micros spent on a request of this kind.
func (k Kind) Cost(micros int64) Spend {
	if k == KindFree {
		return Spend{Trial: micros, Total: micros}
	}
	return Spend{Total: micros}
}

type RequestState string

const (
	StateHeld     RequestState = "held"
	StateSpent    RequestState = "spent"
	StateReturned RequestState = "returned"
)

// EntryReason is why a balance changed.
type EntryReason string

const (
	ReasonTrial    EntryReason = "trial"
	ReasonPurchase EntryReason = "purchase"
	ReasonHold     EntryReason = "hold"
	ReasonReturn   EntryReason = "return"
	ReasonGrant    EntryReason = "grant"
	ReasonRefund   EntryReason = "refund"
)

type Balance struct{ Free, Paid int }

// Usage is what the AI service reported for a request, and its cost.
type Usage struct {
	InputTokens, OutputTokens int
	CostMicros                int64
}

type CreditAccount struct {
	UserID  uuid.UUID
	Balance Balance
	// TrialDecidedAt is nil until the free credits were given or refused for good.
	TrialDecidedAt *time.Time
}

// Entry is one line of the append-only credit history.
type Entry struct {
	UserID uuid.UUID
	Kind   Kind
	Delta  int
	Reason EntryReason
	// The order, request and bank transaction it belongs to, where there is one.
	OrderID, RequestID, TransactionID *uuid.UUID
	Note                              string
	At                                time.Time
}

// HistoryItem is one row of the history a person sees. A request is one row,
// also when its credit came back.
type HistoryItem struct {
	ID      int64
	Reason  EntryReason
	Kind    Kind
	Delta   int
	At      time.Time
	Pack    PackID  // purchases and their refunds
	Feature Feature // use
	// OrderCode is of the person's own order, so empty when the credits came from
	// somebody else's.
	OrderCode string
	// Returned is whether the credit this row took came back.
	Returned bool
}

// AIRequest is one request to EzCV AI. It outlives its user, for the books.
type AIRequest struct {
	ID        uuid.UUID
	UserID    *uuid.UUID
	Feature   Feature
	Kind      Kind
	State     RequestState
	Month     time.Time
	Model     string
	Usage     Usage
	CreatedAt time.Time
	SettledAt *time.Time
}

// Spend is an AI cost in micro-USD. Trial is the part free credits caused.
type Spend struct{ Trial, Total int64 }

// Fits reports whether add still fits within limit. The trial budget stops only
// what adds to it.
func (s Spend) Fits(add, limit Spend) bool {
	return s.Total+add.Total <= limit.Total && (add.Trial == 0 || s.Trial+add.Trial <= limit.Trial)
}

// Access is what decides about EzCV AI before any balance is read.
type Access struct {
	Account AccountStatus
	// Configured is whether the owner has set an AI key.
	Configured bool
	// Unlimited opens EzCV AI to every session, without credits.
	Unlimited bool
}

// Refusal is nil for a confirmed account, which may have and buy credits.
func (a AccountStatus) Refusal() *errs.Error {
	switch {
	case !a.Registered:
		return errs.Forbidden(CodeRegistrationRequired, "Create an account to use EzCV AI", nil)
	case !a.EmailConfirmed:
		return errs.Forbidden(CodeEmailNotVerified, "Confirm your email address to use EzCV AI", nil)
	}
	return nil
}

// Refusal is nil when the caller may use EzCV AI as far as Access knows.
func (a Access) Refusal() *errs.Error {
	if !a.Unlimited {
		if refusal := a.Account.Refusal(); refusal != nil {
			return refusal
		}
	}
	if !a.Configured {
		return errs.Unavailable(CodeNotConfigured, "EzCV AI is not available on this server")
	}
	return nil
}

// Standing is everything that decides whether a request may start now.
type Standing struct {
	Access
	Balance Balance
	// ReturnedOrHeld is how many credits came back today from requests that cost
	// something, or are held now.
	ReturnedOrHeld int
	// Month is what this month's requests cost so far, running ones included.
	Month Spend
}

// Decision is the credit the next request takes, or why there can be none.
type Decision struct {
	Kind    Kind
	Refusal *errs.Error
	// ResumesAt is when a refusal ends by itself; nil when it does not.
	ResumesAt *time.Time
	// TrialExhausted is true when free credits are left but stopped for the
	// month. Paid ones still work.
	TrialExhausted bool
}

// Decide is the one place that says who may use EzCV AI. Of several reasons it
// gives the first one the person can act on.
func (s Standing) Decide(now time.Time, limit Spend) Decision {
	d := Decision{
		TrialExhausted: !s.Unlimited && s.Balance.Free > 0 && s.Month.Trial+ReserveMicros > limit.Trial,
	}
	refuse := func(e *errs.Error, resumesAt time.Time) Decision {
		d.Refusal = e
		if !resumesAt.IsZero() {
			e.Meta = map[string]any{"resumesAt": resumesAt}
			d.ResumesAt = &resumesAt
		}
		return d
	}

	if e := s.Refusal(); e != nil {
		return refuse(e, time.Time{})
	}
	if !s.Unlimited && s.ReturnedOrHeld >= MaxReturnsPerDay {
		return refuse(errs.TooManyRequests(CodePausedToday, "Too many requests were stopped today; EzCV AI is paused until tomorrow"), NextDay(now))
	}
	if !s.Month.Fits(KindPaid.Cost(ReserveMicros), limit) {
		return refuse(errs.Unavailable(CodeBudgetReached, "EzCV AI is paused until next month"), NextMonth(now))
	}
	switch {
	case s.Unlimited:
		d.Kind = KindUnlimited
	case s.Balance.Free > 0 && !d.TrialExhausted:
		d.Kind = KindFree
	case s.Balance.Paid > 0:
		d.Kind = KindPaid
	default:
		var resumesAt time.Time
		if d.TrialExhausted {
			resumesAt = NextMonth(now)
		}
		return refuse(errs.PaymentRequired(CodeCreditsExhausted, "No credits left"), resumesAt)
	}
	return d
}

// TrialAddress is the mailbox behind an address, so that one mailbox gets free
// credits once: lower case, without "+tag", and for Gmail without dots.
func TrialAddress(email string) string {
	address := strings.ToLower(strings.TrimSpace(email))
	at := strings.LastIndexByte(address, '@')
	if at < 0 {
		return address
	}
	local, host := address[:at], address[at+1:]
	if tag := strings.IndexByte(local, '+'); tag > 0 {
		local = local[:tag]
	}
	if host == "gmail.com" || host == "googlemail.com" {
		local, host = strings.ReplaceAll(local, ".", ""), "gmail.com"
	}
	return local + "@" + host
}
