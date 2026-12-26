package maintenance

import (
	"context"
	"crypto/subtle"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const runTimeout = 60 * time.Second

// Handler serves POST /api/v1/internal/jobs/maintenance. It requires
// "Authorization: Bearer <secret>"; with an empty secret it answers 503 so the
// endpoint can never be opened by a missing configuration value.
func Handler(secret string, d Deps) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if secret == "" {
			httpx.WriteError(w, r, errs.Unavailable("MAINTENANCE_DISABLED", "Maintenance endpoint is not configured"))
			return
		}
		token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || subtle.ConstantTimeCompare([]byte(token), []byte(secret)) != 1 {
			httpx.WriteError(w, r, errs.Unauthorized("UNAUTHORIZED", "Invalid or missing credentials"))
			return
		}

		// Longer than the server gives other answers; without this a run that took
		// its time would look failed to the scheduler.
		_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(runTimeout + 5*time.Second))
		ctx, cancel := context.WithTimeout(r.Context(), runTimeout)
		defer cancel()

		rep, err := Run(ctx, d, time.Now().UTC())
		slog.InfoContext(r.Context(), "maintenance run finished",
			"guests", rep.GuestsDeleted,
			"refreshTokens", rep.RefreshTokensDeleted,
			"idempotencyKeys", rep.IdempotencyKeysDeleted,
			"rateLimitWindows", rep.RateLimitWindowsDeleted,
			"emailChallenges", rep.EmailChallengesDeleted,
			"agentAudits", rep.AgentAuditsDeleted,
			"agentPairings", rep.AgentPairingsDeleted,
			"trashedDocuments", rep.TrashedDocumentsDeleted,
			"staleHolds", rep.StaleHoldsReturned,
			"transfersRecovered", rep.TransfersRecovered,
			"attentionMails", rep.AttentionMailsSent,
		)
		if err != nil {
			httpx.WriteError(w, r, errs.Internal("MAINTENANCE_FAILED", "Maintenance run failed", err))
			return
		}
		httpx.WriteJSON(w, http.StatusOK, rep)
	})
}
