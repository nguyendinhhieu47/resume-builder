package domain

import (
	"context"
	"strings"
	"time"
	"unicode"

	"github.com/google/uuid"
)

// Rules for emailed codes.
const (
	CodeLength      = 6
	CodeTTL         = 30 * time.Minute
	MaxCodeAttempts = 5
	// CodeCooldown is the wait between two emails of one kind to one user.
	CodeCooldown = 60 * time.Second
)

// ChallengePurpose is what an emailed code is for. The values are the ones the
// email_challenges table accepts.
type ChallengePurpose string

const (
	PurposeVerifyEmail   ChallengePurpose = "verify_email"
	PurposeChangeEmail   ChallengePurpose = "change_email"
	PurposeResetPassword ChallengePurpose = "reset_password"
)

// Challenge is the one emailed code a user has for one purpose.
type Challenge struct {
	UserID  uuid.UUID
	Purpose ChallengePurpose
	// ID changes with every email, so an action on it cannot touch a later code.
	ID         uuid.UUID
	Email      string
	CodeHash   string
	Attempts   int
	SentAt     time.Time
	ExpiresAt  time.Time
	ConsumedAt *time.Time
}

// Live reports whether the code is unused and unexpired. SpendAttempt repeats it in SQL.
func (c Challenge) Live(now time.Time) bool { return c.ConsumedAt == nil && c.ExpiresAt.After(now) }

// AttemptsLeft is how many wrong codes may still follow.
func (c Challenge) AttemptsLeft() int { return max(MaxCodeAttempts-c.Attempts, 0) }

// ResendAt is when another email of this kind may be sent.
func (c Challenge) ResendAt() time.Time { return c.SentAt.Add(CodeCooldown) }

type ChallengeRepository interface {
	// Start stores c unless one of the same kind was sent after cooldownBefore; then ok is false and prev is that one.
	Start(ctx context.Context, c Challenge, cooldownBefore time.Time) (prev Challenge, ok bool, err error)
	Get(ctx context.Context, userID uuid.UUID, p ChallengePurpose) (Challenge, error)
	// SpendAttempt atomically adds one attempt to a live challenge and returns it; NotFound when none is live.
	SpendAttempt(ctx context.Context, userID uuid.UUID, p ChallengePurpose, now time.Time) (Challenge, error)
	// Consume marks exactly this challenge used; false when it already was or has been replaced.
	Consume(ctx context.Context, userID uuid.UUID, p ChallengePurpose, id uuid.UUID, now time.Time) (bool, error)
	Delete(ctx context.Context, userID uuid.UUID, p ChallengePurpose, id uuid.UUID) error
	// DeletePurpose removes the user's code of one kind, whichever it is.
	DeletePurpose(ctx context.Context, userID uuid.UUID, p ChallengePurpose) error
	DeleteExpired(ctx context.Context, before time.Time) (int64, error)
}

// CodeDay is the day an email sent at t counts for. Days are UTC.
func CodeDay(t time.Time) time.Time { return t.UTC().Truncate(24 * time.Hour) }

// CodeCounter counts the code emails the whole service sends in a day.
type CodeCounter interface {
	// Add counts one email and returns the day's new total. Inside a transaction
	// other callers wait for the outcome, and a rollback takes the email back.
	Add(ctx context.Context, day time.Time) (int, error)
	Total(ctx context.Context, day time.Time) (int, error)
}

// CodeHasher makes codes and the keyed hash they are stored as.
type CodeHasher interface {
	Generate() (string, error)
	Hash(challengeID uuid.UUID, code string) string
	// ResetProof is the secret part of a ResetLink. Nothing of it is stored: a new
	// email has a new challenge ID, which ends the link of the one before.
	ResetProof(challengeID uuid.UUID) []byte
}

// NormalizeCode accepts a code as people type or paste it: spaces and hyphens
// are dropped and full-width digits (Japanese and Chinese keyboards) become
// ASCII. ok is false unless exactly CodeLength digits remain.
func NormalizeCode(raw string) (string, bool) {
	var b strings.Builder
	for _, r := range raw {
		switch {
		case unicode.IsSpace(r) || unicode.Is(unicode.Pd, r):
			continue
		case r >= '０' && r <= '９':
			r = '0' + (r - '０')
		}
		if r < '0' || r > '9' || b.Len() == CodeLength {
			return "", false
		}
		b.WriteRune(r)
	}
	if b.Len() != CodeLength {
		return "", false
	}
	return b.String(), true
}
