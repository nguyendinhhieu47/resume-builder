package httpdelivery

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
)

// Forgot and reset answer no sooner than this, so that their timing does not say
// whether an address has an account. Sending is synchronous (nothing may run
// after the response), so forgot's minimum is longer than the deadline the app
// gives a reset send (2 s).
const (
	forgotMinDuration = 2500 * time.Millisecond
	resetMinDuration  = time.Second
)

type ForgotPasswordRequest struct {
	Email  string `json:"email"`
	Locale string `json:"locale"`
}

type ResetPasswordRequest struct {
	Email       string `json:"email"`
	Code        string `json:"code"`
	NewPassword string `json:"newPassword"`
	// Locale is the language of the "password changed" email.
	Locale string `json:"locale"`
}

func (h *Handler) ForgotPassword(w http.ResponseWriter, r *http.Request) {
	deadline := time.Now().Add(h.forgotMin)
	err := h.forgotPassword(w, r)
	waitUntil(r.Context(), deadline)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusAccepted, struct{}{})
}

// forgotPassword counts a request against the limits only if it may send.
//
// The IP limit is answered with a 429, so whether a request counts against it
// must not depend on the account: a repeat is told by the address alone. The
// address's own limits are silent, so they can also skip a known account whose
// cooldown is still running.
func (h *Handler) forgotPassword(w http.ResponseWriter, r *http.Request) error {
	ctx, l := r.Context(), h.limiters
	if err := h.service.EmailAvailable(); err != nil {
		return err
	}
	var req ForgotPasswordRequest
	decodeErr := httpx.DecodeJSON(w, r, &req)
	// The same key for every spelling of an address, account or not.
	email, emailErr := domain.NormalizeEmail(req.Email)
	valid := decodeErr == nil && emailErr == nil
	key := "email:" + email
	if valid && !l.EmailResetRepeat.Permit(ctx, l.Store, key) {
		return nil
	}
	if !l.EmailIP.Permit(ctx, l.Store, ratelimit.ClientIP(r)) {
		return errEmailLimit()
	}
	if decodeErr != nil {
		return decodeErr
	}
	if valid {
		if h.service.ResetCoolingDown(ctx, email) {
			return nil
		}
		if !l.EmailResetHour.Permit(ctx, l.Store, key) || !l.EmailResetDay.Permit(ctx, l.Store, key) {
			// Answered like any other request: a 429 here would be a second answer.
			slog.WarnContext(ctx, "password reset email limit reached", "traceId", httpx.TraceID(r))
			return nil
		}
	}
	return h.service.ForgotPassword(ctx, req.Email, req.Locale)
}

func (h *Handler) ResetPassword(w http.ResponseWriter, r *http.Request) {
	deadline := time.Now().Add(h.resetMin)
	err := h.resetPassword(w, r)
	waitUntil(r.Context(), deadline)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) resetPassword(w http.ResponseWriter, r *http.Request) error {
	if err := h.service.EmailAvailable(); err != nil {
		return err
	}
	if !h.limiters.EmailCodeIP.Permit(r.Context(), h.limiters.Store, ratelimit.ClientIP(r)) {
		return errCodeLimit()
	}
	var req ResetPasswordRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		return err
	}
	return h.service.ResetPassword(r.Context(), app.ResetPasswordCommand{
		Email:       req.Email,
		Code:        req.Code,
		NewPassword: req.NewPassword,
		Locale:      req.Locale,
	})
}

// waitUntil returns at deadline, or as soon as the request is cancelled.
func waitUntil(ctx context.Context, deadline time.Time) {
	timer := time.NewTimer(time.Until(deadline))
	defer timer.Stop()
	select {
	case <-timer.C:
	case <-ctx.Done():
	}
}
