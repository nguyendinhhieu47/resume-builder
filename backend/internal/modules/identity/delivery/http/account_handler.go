package httpdelivery

import (
	"net/http"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type UpdateProfileRequest struct {
	Name     *string `json:"name"`
	Username *string `json:"username"`
}

type EmailChangeRequest struct {
	NewEmail        string `json:"newEmail"`
	CurrentPassword string `json:"currentPassword"`
	Locale          string `json:"locale"`
}

type ResendEmailChangeRequest struct {
	Locale string `json:"locale"`
}

type ConfirmEmailChangeRequest struct {
	Code string `json:"code"`
	// Locale is the language of the notice to the old address.
	Locale string `json:"locale"`
}

type ChangePasswordRequest struct {
	CurrentPassword string `json:"currentPassword"`
	NewPassword     string `json:"newPassword"`
	Locale          string `json:"locale"`
}

type DeleteAccountRequest struct {
	CurrentPassword string `json:"currentPassword"`
	Locale          string `json:"locale"`
}

func (h *Handler) UpdateProfile(w http.ResponseWriter, r *http.Request) {
	p, ok := h.caller(w, r)
	if !ok {
		return
	}
	var req UpdateProfileRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	user, err := h.service.UpdateProfile(r.Context(), p.UserID, app.UpdateProfileCommand{Name: req.Name, Username: req.Username})
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	h.writeMe(w, r, user)
}

func (h *Handler) RequestEmailChange(w http.ResponseWriter, r *http.Request) {
	p, ok := h.caller(w, r)
	if !ok {
		return
	}
	var req EmailChangeRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	if !h.permitPasswordCheck(w, r, p.UserID) {
		return
	}
	user, err := h.service.RequestEmailChange(r.Context(), p.UserID, app.EmailChangeCommand{
		NewEmail:        req.NewEmail,
		CurrentPassword: req.CurrentPassword,
		Locale:          req.Locale,
		Permit:          h.permitChangeEmail(r, p.UserID),
	})
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	h.writeMe(w, r, user)
}

func (h *Handler) ResendEmailChange(w http.ResponseWriter, r *http.Request) {
	p, ok := h.caller(w, r)
	if !ok {
		return
	}
	var req ResendEmailChangeRequest
	if err := httpx.DecodeOptionalJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	if err := h.service.ResendEmailChange(r.Context(), p.UserID, req.Locale, h.permitChangeEmail(r, p.UserID)); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) ConfirmEmailChange(w http.ResponseWriter, r *http.Request) {
	p, ok := h.caller(w, r)
	if !ok {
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
	var req ConfirmEmailChangeRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	user, err := h.service.ConfirmEmailChange(r.Context(), p.UserID, p.IssuedAt, req.Code, req.Locale)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	h.writeMe(w, r, user)
}

func (h *Handler) CancelEmailChange(w http.ResponseWriter, r *http.Request) {
	p, ok := h.caller(w, r)
	if !ok {
		return
	}
	if err := h.service.CancelEmailChange(r.Context(), p.UserID); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) ChangePassword(w http.ResponseWriter, r *http.Request) {
	p, ok := h.caller(w, r)
	if !ok {
		return
	}
	var req ChangePasswordRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	if !h.permitPasswordCheck(w, r, p.UserID) {
		return
	}
	session, err := h.service.ChangePassword(r.Context(), p.UserID, app.ChangePasswordCommand{
		CurrentPassword: req.CurrentPassword,
		NewPassword:     req.NewPassword,
		Locale:          req.Locale,
		TokenIssuedAt:   p.IssuedAt,
	})
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, h.authDTO(session))
}

func (h *Handler) RevokeOtherSessions(w http.ResponseWriter, r *http.Request) {
	p, ok := h.caller(w, r)
	if !ok {
		return
	}
	session, err := h.service.RevokeOtherSessions(r.Context(), p.UserID, p.IssuedAt)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, h.authDTO(session))
}

func (h *Handler) DeleteAccount(w http.ResponseWriter, r *http.Request) {
	p, ok := h.caller(w, r)
	if !ok {
		return
	}
	var req DeleteAccountRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	if !h.permitPasswordCheck(w, r, p.UserID) {
		return
	}
	err := h.service.DeleteAccount(r.Context(), p.UserID, app.DeleteAccountCommand{
		CurrentPassword: req.CurrentPassword,
		Locale:          req.Locale,
		TokenIssuedAt:   p.IssuedAt,
	})
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// caller is the signed-in user; it answers 401 itself.
func (h *Handler) caller(w http.ResponseWriter, r *http.Request) (middleware.AuthPrincipal, bool) {
	p, ok := middleware.PrincipalFromContext(r.Context())
	if !ok || p.UserID == uuid.Nil {
		httpx.WriteError(w, r, errs.Unauthorized("UNAUTHORIZED", "Authentication required"))
		return p, false
	}
	return p, true
}

// permitPasswordCheck counts one check of the current password; it answers 429
// itself.
func (h *Handler) permitPasswordCheck(w http.ResponseWriter, r *http.Request, uid uuid.UUID) bool {
	if h.limiters.CurrentPassword.Permit(r.Context(), h.limiters.Store, uid.String()) {
		return true
	}
	httpx.WriteError(w, r, errs.TooManyRequests("RATE_LIMITED", "Too many password checks; please try again later"))
	return false
}

// permitChangeEmail counts one change email against the same limits as the
// confirm email.
func (h *Handler) permitChangeEmail(r *http.Request, uid uuid.UUID) func() error {
	return func() error {
		if !h.permitVerifyEmail(r.Context(), ratelimit.ClientIP(r), uid) {
			return errEmailLimit()
		}
		return nil
	}
}
