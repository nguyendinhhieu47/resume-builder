// Package maintenance runs the periodic jobs: data retention, and what billing
// has to look after between requests. It is invoked by a scheduler through Handler, so it
// works when instances scale to zero.
package maintenance

import (
	"context"
	"errors"
	"fmt"
	"time"
)

const (
	guestInactivity = 90 * 24 * time.Hour
	windowRetention = 24 * time.Hour
	// How long what agents did stays in the activity list, and their ended
	// pairings, which that list names.
	agentHistory = 90 * 24 * time.Hour
	// What the trash promises people. Its list leaves older documents out by the
	// same number (queries.sql of the document module).
	trashRetention = 30 * 24 * time.Hour
)

// Deps are what the maintenance run works on. A nil dependency is skipped.
type Deps struct {
	Guests interface {
		CleanupInactiveGuests(context.Context, time.Duration) (int64, error)
	}
	RefreshTokens interface {
		DeleteExpired(context.Context, time.Time) (int64, error)
	}
	Idempotency interface {
		DeleteOlderThan(context.Context, time.Time) (int64, error)
	}
	RateLimits interface {
		DeleteBefore(context.Context, time.Time) (int64, error)
	}
	EmailChallenges interface {
		DeleteExpired(context.Context, time.Time) (int64, error)
	}
	AgentAudits interface {
		DeleteBefore(context.Context, time.Time) (int64, error)
	}
	AgentPairings interface {
		DeleteEndedPairings(context.Context, time.Time) (int64, error)
	}
	Trash interface {
		DeleteTrashedBefore(context.Context, time.Time) (int64, error)
	}
	Credits interface {
		ReleaseStale(context.Context, time.Time) (int64, error)
		Reconcile(context.Context, time.Time) (int, error)
		NotifyAttention(context.Context) (int, error)
		AlertBudget(context.Context, time.Time) error
	}
}

// Report holds how much each step did, also when it failed midway.
type Report struct {
	GuestsDeleted           int64 `json:"guestsDeleted"`
	RefreshTokensDeleted    int64 `json:"refreshTokensDeleted"`
	IdempotencyKeysDeleted  int64 `json:"idempotencyKeysDeleted"`
	RateLimitWindowsDeleted int64 `json:"rateLimitWindowsDeleted"`
	EmailChallengesDeleted  int64 `json:"emailChallengesDeleted"`
	AgentAuditsDeleted      int64 `json:"agentAuditsDeleted"`
	AgentPairingsDeleted    int64 `json:"agentPairingsDeleted"`
	TrashedDocumentsDeleted int64 `json:"trashedDocumentsDeleted"`
	StaleHoldsReturned      int64 `json:"staleHoldsReturned"`
	TransfersRecovered      int64 `json:"transfersRecovered"`
	AttentionMailsSent      int64 `json:"attentionMailsSent"`
}

// Run executes every step. A failing step does not stop the others;
// the errors are joined. Nil dependencies are skipped and report 0.
func Run(ctx context.Context, d Deps, now time.Time) (Report, error) {
	var rep Report
	var errList []error

	step := func(name string, out *int64, fn func() (int64, error)) {
		n, err := fn()
		if err != nil {
			errList = append(errList, fmt.Errorf("%s: %w", name, err))
		}
		*out = n
	}

	// All steps share one deadline. What people paid for comes first, and guests
	// last: deleting them can take the longest and may as well go on next time.
	if d.Credits != nil {
		step("stale holds", &rep.StaleHoldsReturned, func() (int64, error) {
			return d.Credits.ReleaseStale(ctx, now)
		})
		step("bank transfers", &rep.TransfersRecovered, func() (int64, error) {
			n, err := d.Credits.Reconcile(ctx, now)
			return int64(n), err
		})
		// After the transfers, since a recovered one may need a mail.
		step("attention mails", &rep.AttentionMailsSent, func() (int64, error) {
			n, err := d.Credits.NotifyAttention(ctx)
			return int64(n), err
		})
		if err := d.Credits.AlertBudget(ctx, now); err != nil {
			errList = append(errList, fmt.Errorf("budget alert: %w", err))
		}
	}
	if d.RefreshTokens != nil {
		step("refresh tokens", &rep.RefreshTokensDeleted, func() (int64, error) {
			return d.RefreshTokens.DeleteExpired(ctx, now)
		})
	}
	if d.Idempotency != nil {
		step("idempotency keys", &rep.IdempotencyKeysDeleted, func() (int64, error) {
			return d.Idempotency.DeleteOlderThan(ctx, now.Add(-windowRetention))
		})
	}
	if d.RateLimits != nil {
		step("rate limits", &rep.RateLimitWindowsDeleted, func() (int64, error) {
			return d.RateLimits.DeleteBefore(ctx, now.Add(-windowRetention))
		})
	}
	if d.EmailChallenges != nil {
		// Kept a day past expiry, so a late attempt is still told why it failed.
		step("email challenges", &rep.EmailChallengesDeleted, func() (int64, error) {
			return d.EmailChallenges.DeleteExpired(ctx, now.Add(-windowRetention))
		})
	}
	if d.AgentAudits != nil {
		step("agent audits", &rep.AgentAuditsDeleted, func() (int64, error) {
			return d.AgentAudits.DeleteBefore(ctx, now.Add(-agentHistory))
		})
	}
	if d.AgentPairings != nil {
		step("agent pairings", &rep.AgentPairingsDeleted, func() (int64, error) {
			return d.AgentPairings.DeleteEndedPairings(ctx, now.Add(-agentHistory))
		})
	}
	if d.Trash != nil {
		step("trash", &rep.TrashedDocumentsDeleted, func() (int64, error) {
			return d.Trash.DeleteTrashedBefore(ctx, now.Add(-trashRetention))
		})
	}
	if d.Guests != nil {
		step("guests", &rep.GuestsDeleted, func() (int64, error) {
			return d.Guests.CleanupInactiveGuests(ctx, guestInactivity)
		})
	}

	return rep, errors.Join(errList...)
}
