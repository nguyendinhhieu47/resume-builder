package httpdelivery

import (
	"context"
	"net/http"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type SendVerificationRequest struct {
	Locale string `json:"locale"`
}

type ConfirmEmailRequest struct {
	Code string `json:"code"`
}

func (h *Handler) SendVerification(w http.ResponseWriter, r *http.Request) {
	uid, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, r, errs.Unauthorized("UNAUTHORIZED", "Authentication required"))
		return
	}
	var req SendVerificationRequest
	if err := httpx.DecodeOptionalJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	// First, so that a press that sends nothing uses up no limit.
	if err := h.service.CheckVerificationSend(r.Context(), uid); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	if !h.permitVerifyEmail(r.Context(), ratelimit.ClientIP(r), uid) {
		httpx.WriteError(w, r, errEmailLimit())
		return
	}
	if err := h.service.SendVerification(r.Context(), uid, req.Locale); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) ConfirmEmail(w http.ResponseWriter, r *http.Request) {
	uid, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, r, errs.Unauthorized("UNAUTHORIZED", "Authentication required"))
		return
	}
	if err := h.service.EmailAvailable(); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	if !h.limiters.EmailCodeIP.Permit(r.Context(), h.limiters.Store, ratelimit.ClientIP(r)) {
		httpx.WriteError(w, r, errCodeLimit())
		return
	}
	var req ConfirmEmailRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	user, err := h.service.ConfirmEmail(r.Context(), uid, req.Code)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, h.userDTO(user))
}

// permitVerifyEmail counts one confirm email against the IP and the account.
func (h *Handler) permitVerifyEmail(ctx context.Context, ip string, uid uuid.UUID) bool {
	l := h.limiters
	return l.EmailIP.Permit(ctx, l.Store, ip) &&
		l.EmailVerifyHour.Permit(ctx, l.Store, uid.String()) &&
		l.EmailVerifyDay.Permit(ctx, l.Store, uid.String()) &&
		l.EmailBudgetIP.Permit(ctx, l.Store, ip)
}

func errEmailLimit() error {
	return errs.TooManyRequests("EMAIL_LIMIT", "Too many emails requested; please try again later")
}

func errCodeLimit() error {
	return errs.TooManyRequests("RATE_LIMITED", "Too many code attempts; please try again later")
}
