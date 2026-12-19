package httpdelivery

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// Limiters holds per-user limits for AI endpoints. Chat is shared by chat and review.
type Limiters struct {
	Store  ratelimit.Store
	Assist ratelimit.Policy
	Chat   ratelimit.Policy
}

// Routes mounts the AI endpoints. The caller must wrap it in an authentication middleware.
func (h *Handler) Routes(limiters Limiters) chi.Router {
	r := chi.NewRouter()
	r.Post("/assist", limited(limiters.Store, limiters.Assist, "AI assist rate limit exceeded", h.Assist))
	r.Post("/chat", limited(limiters.Store, limiters.Chat, "AI chat rate limit exceeded", h.Chat))
	r.Post("/review", limited(limiters.Store, limiters.Chat, "AI review rate limit exceeded", h.Review))
	return r
}

func limited(s ratelimit.Store, p ratelimit.Policy, msg string, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !allow(r, s, p) {
			httpx.WriteError(w, r, errs.TooManyRequests("RATE_LIMITED", msg))
			return
		}
		next(w, r)
	}
}

// allow is the single limiter call site, keyed by the authenticated user.
func allow(r *http.Request, s ratelimit.Store, p ratelimit.Policy) bool {
	uid, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		return false
	}
	return p.Permit(r.Context(), s, "user:"+uid.String())
}
