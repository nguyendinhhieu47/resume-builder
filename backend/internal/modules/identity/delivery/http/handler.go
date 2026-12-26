package httpdelivery

import (
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type RegisterRequest struct {
	Name     string `json:"name"`
	Email    string `json:"email"`
	Password string `json:"password"`
	Locale   string `json:"locale"`
}

type LoginRequest struct {
	Email      string `json:"email"`
	Password   string `json:"password"`
	MergeGuest *bool  `json:"mergeGuest,omitempty"`
}

type RefreshRequest struct {
	RefreshToken string `json:"refreshToken"`
}

type LogoutRequest struct {
	// RefreshToken alone is enough: the access token may have expired.
	RefreshToken string `json:"refreshToken"`
}

type UserDTO struct {
	ID            uuid.UUID `json:"id"`
	Email         string    `json:"email"`
	Username      string    `json:"username"`
	Name          string    `json:"name"`
	Role          string    `json:"role"`
	IsAnonymous   bool      `json:"isAnonymous"`
	AvatarURL     *string   `json:"avatarUrl"`
	TotpEnabled   bool      `json:"totpEnabled"`
	CreatedAt     time.Time `json:"createdAt"`
	UpdatedAt     time.Time `json:"updatedAt"`
	EmailVerified bool      `json:"emailVerified"`
	// EmailServiceEnabled is a fact about the server: without it nothing asks
	// the user to confirm their address.
	EmailServiceEnabled bool `json:"emailServiceEnabled"`
}

// MeDTO is the user plus the codes it is waiting on.
type MeDTO struct {
	UserDTO
	// ResendAvailableAt is set while a confirm code is live.
	ResendAvailableAt *time.Time `json:"resendAvailableAt"`
	// PendingEmail and PendingEmailResendAvailableAt are set while a change
	// code is live.
	PendingEmail                  *string    `json:"pendingEmail"`
	PendingEmailResendAvailableAt *time.Time `json:"pendingEmailResendAvailableAt"`
}

type RegisterResponseDTO struct {
	AuthResponseDTO
	VerificationSent bool `json:"verificationSent"`
}

type AuthResponseDTO struct {
	AccessToken  string  `json:"accessToken"`
	RefreshToken string  `json:"refreshToken"`
	User         UserDTO `json:"user"`
}

type GuestSummaryDTO struct {
	DocumentsCount    int `json:"documentsCount"`
	ApplicationsCount int `json:"applicationsCount"`
}

func (h *Handler) userDTO(u domain.User) UserDTO {
	return UserDTO{
		ID:          u.ID,
		Email:       u.Email,
		Username:    u.Username,
		Name:        u.Name,
		Role:        u.Role,
		IsAnonymous: u.IsAnonymous,
		AvatarURL:   u.AvatarURL,
		TotpEnabled: u.TotpEnabled,
		CreatedAt:   u.CreatedAt,
		UpdatedAt:   u.UpdatedAt,

		EmailVerified:       u.EmailVerifiedAt != nil,
		EmailServiceEnabled: h.service.EmailEnabled(),
	}
}

func (h *Handler) authDTO(s app.AuthSession) AuthResponseDTO {
	return AuthResponseDTO{AccessToken: s.AccessToken, RefreshToken: s.RefreshToken, User: h.userDTO(s.User)}
}

// RateLimiters holds the auth endpoint policies. A nil Store disables them.
type RateLimiters struct {
	Store      ratelimit.Store
	Guest      ratelimit.Policy
	LoginIP    ratelimit.Policy
	LoginEmail ratelimit.Policy
	RegisterIP ratelimit.Policy
	RefreshIP  ratelimit.Policy
	// EmailIP limits the emails of every kind one address may ask for.
	EmailIP ratelimit.Policy
	// EmailBudgetIP limits one address's share of the emails the service may send
	// in a day (app.WithDailyCodeLimit), those of registrations included.
	EmailBudgetIP   ratelimit.Policy
	EmailVerifyHour ratelimit.Policy
	EmailVerifyDay  ratelimit.Policy
	// EmailResetHour and EmailResetDay count an email address together with the IP
	// that asks, so that nobody uses up the reset emails of someone else.
	EmailResetHour ratelimit.Policy
	EmailResetDay  ratelimit.Policy
	// EmailResetAll counts an email address alone: what its inbox may get.
	EmailResetAll ratelimit.Policy
	// EmailCodeIP limits how many codes one address may try.
	EmailCodeIP ratelimit.Policy
	// CurrentPassword limits how often an account's password may be checked.
	CurrentPassword ratelimit.Policy
}

type Handler struct {
	service   *app.Service
	jwtSecret string
	userCheck middleware.SessionChecker
	// freshCheck asks the database, for what changes the account.
	freshCheck middleware.SessionChecker
	limiters   RateLimiters
	// emailKeySecret hashes the addresses that limits are counted by.
	emailKeySecret []byte
	// The shortest time forgot and reset take to answer.
	forgotMin time.Duration
	resetMin  time.Duration
}

func NewHandler(service *app.Service, jwtSecret string, userCheck middleware.SessionChecker, limiters ...RateLimiters) *Handler {
	var lim RateLimiters
	if len(limiters) > 0 {
		lim = limiters[0]
	}
	return &Handler{
		service:    service,
		jwtSecret:  jwtSecret,
		userCheck:  userCheck,
		freshCheck: userCheck,
		limiters:   lim,

		emailKeySecret: newEmailKeySecret(jwtSecret),

		forgotMin: forgotMinDuration,
		resetMin:  resetMinDuration,
	}
}

// WithFreshSessionCheck gives the endpoints that change the account a session
// check without a cache: a token revoked moments ago must not get through.
func (h *Handler) WithFreshSessionCheck(check middleware.SessionChecker) *Handler {
	h.freshCheck = check
	return h
}

func (h *Handler) Routes() chi.Router {
	r := chi.NewRouter()
	requireAuth := middleware.RequireAuth(h.jwtSecret)
	if h.userCheck != nil {
		requireAuth = middleware.RequireAuthWithUserCheck(h.jwtSecret, h.userCheck)
	}
	r.Post("/guest", h.Guest)
	r.With(middleware.OptionalAuth(h.jwtSecret)).Post("/register", h.Register)
	r.With(middleware.OptionalAuth(h.jwtSecret)).Post("/login", h.Login)
	r.Post("/refresh", h.Refresh)
	r.Post("/logout", h.logout(requireAuth))
	r.With(requireAuth).Get("/me", h.Me)
	r.With(requireAuth).Get("/guest/summary", h.GuestSummary)
	r.With(requireAuth).Post("/email/verification/send", h.SendVerification)
	r.With(requireAuth).Post("/email/verification/confirm", h.ConfirmEmail)
	r.Post("/password/forgot", h.ForgotPassword)
	r.Post("/password/reset", h.ResetPassword)

	fresh := middleware.RequireAuth(h.jwtSecret)
	if h.freshCheck != nil {
		fresh = middleware.RequireAuthWithUserCheck(h.jwtSecret, h.freshCheck)
	}
	r.Group(func(account chi.Router) {
		account.Use(fresh)
		account.Patch("/profile", h.UpdateProfile)
		account.Post("/email/change", h.RequestEmailChange)
		account.Post("/email/change/resend", h.ResendEmailChange)
		account.Post("/email/change/confirm", h.ConfirmEmailChange)
		account.Delete("/email/change", h.CancelEmailChange)
		account.Post("/account/delete", h.DeleteAccount)
	})
	// These two answer with a refresh token.
	r.Group(func(account chi.Router) {
		account.Use(middleware.RequireBearer, fresh)
		account.Post("/password/change", h.ChangePassword)
		account.Post("/sessions/revoke-others", h.RevokeOtherSessions)
	})
	return r
}

func (h *Handler) Guest(w http.ResponseWriter, r *http.Request) {
	if !h.limiters.Guest.Permit(r.Context(), h.limiters.Store, ratelimit.ClientIP(r)) {
		httpx.WriteError(w, r, errs.TooManyRequests("RATE_LIMITED", "Too many guest sessions created from this IP; please try again later"))
		return
	}
	session, err := h.service.StartGuest(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, h.authDTO(session))
}

func (h *Handler) GuestSummary(w http.ResponseWriter, r *http.Request) {
	uid, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, r, errs.Unauthorized("UNAUTHORIZED", "Authentication required"))
		return
	}
	summary, err := h.service.GuestSummary(r.Context(), uid)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, GuestSummaryDTO{
		DocumentsCount:    summary.DocumentsCount,
		ApplicationsCount: summary.ApplicationsCount,
	})
}

func (h *Handler) Register(w http.ResponseWriter, r *http.Request) {
	ip := ratelimit.ClientIP(r)
	if !h.limiters.RegisterIP.Permit(r.Context(), h.limiters.Store, ip) {
		httpx.WriteError(w, r, errs.TooManyRequests("RATE_LIMITED", "Too many registration attempts; please try again later"))
		return
	}
	var req RegisterRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	var currentUID *uuid.UUID
	if uid, ok := middleware.UserIDFromContext(r.Context()); ok {
		currentUID = &uid
	}
	session, err := h.service.Register(r.Context(), app.RegisterCommand{
		Name:          req.Name,
		Email:         req.Email,
		Password:      req.Password,
		CurrentUserID: currentUID,
		Locale:        req.Locale,
		PermitEmail: func() bool {
			return h.limiters.EmailBudgetIP.Permit(r.Context(), h.limiters.Store, ip)
		},
	})
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, RegisterResponseDTO{
		AuthResponseDTO:  h.authDTO(session),
		VerificationSent: session.VerificationSent,
	})
}

func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	ip := ratelimit.ClientIP(r)
	if !h.limiters.LoginIP.Permit(r.Context(), h.limiters.Store, ip) {
		httpx.WriteError(w, r, errs.TooManyRequests("RATE_LIMITED", "Too many login attempts; please try again later"))
		return
	}
	var req LoginRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	normEmail := strings.ToLower(strings.TrimSpace(req.Email))
	if normEmail != "" && !h.limiters.LoginEmail.Permit(r.Context(), h.limiters.Store, h.emailKey(normEmail)) {
		httpx.WriteError(w, r, errs.TooManyRequests("RATE_LIMITED", "Too many login attempts for this account; please try again later"))
		return
	}
	var currentUID *uuid.UUID
	if uid, ok := middleware.UserIDFromContext(r.Context()); ok {
		currentUID = &uid
	}
	mergeGuest := true
	if req.MergeGuest != nil {
		mergeGuest = *req.MergeGuest
	}
	session, err := h.service.Login(r.Context(), app.LoginCommand{
		Email:         req.Email,
		Password:      req.Password,
		CurrentUserID: currentUID,
		MergeGuest:    mergeGuest,
	})
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, h.authDTO(session))
}

func (h *Handler) Refresh(w http.ResponseWriter, r *http.Request) {
	if !h.limiters.RefreshIP.Permit(r.Context(), h.limiters.Store, ratelimit.ClientIP(r)) {
		httpx.WriteError(w, r, errs.TooManyRequests("RATE_LIMITED", "Too many token refresh requests; please try again later"))
		return
	}
	var req RefreshRequest
	if err := httpx.DecodeOptionalJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	if req.RefreshToken == "" {
		if c, err := r.Cookie("refresh_token"); err == nil {
			req.RefreshToken = c.Value
		}
	}
	session, err := h.service.Refresh(r.Context(), req.RefreshToken)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, h.authDTO(session))
}

func (h *Handler) Me(w http.ResponseWriter, r *http.Request) {
	uid, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, r, errs.Unauthorized("UNAUTHORIZED", "Authentication required"))
		return
	}
	user, err := h.service.GetProfile(r.Context(), uid)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	h.writeMe(w, r, user)
}

// writeMe answers with the user and the codes it is waiting on.
func (h *Handler) writeMe(w http.ResponseWriter, r *http.Request, user domain.User) {
	requests, err := h.service.EmailRequests(r.Context(), user)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	out := MeDTO{UserDTO: h.userDTO(user)}
	if requests.PendingEmail != "" {
		out.PendingEmail = &requests.PendingEmail
	}
	if !requests.ResendAvailableAt.IsZero() {
		out.ResendAvailableAt = &requests.ResendAvailableAt
	}
	if !requests.PendingEmailResendAvailableAt.IsZero() {
		out.PendingEmailResendAvailableAt = &requests.PendingEmailResendAvailableAt
	}
	httpx.WriteJSON(w, http.StatusOK, out)
}

// logout goes by the refresh token when there is one, else by the access token.
func (h *Handler) logout(requireAuth func(http.Handler) http.Handler) http.HandlerFunc {
	byAccessToken := requireAuth(http.HandlerFunc(h.logoutByAccessToken))
	return func(w http.ResponseWriter, r *http.Request) {
		var req LogoutRequest
		if err := httpx.DecodeOptionalJSON(w, r, &req); err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		if strings.TrimSpace(req.RefreshToken) == "" {
			byAccessToken.ServeHTTP(w, r)
			return
		}
		// An unknown token is a session that is already over.
		if _, err := h.service.LogoutByRefreshToken(r.Context(), req.RefreshToken); err != nil {
			httpx.WriteError(w, r, err)
			return
		}
		httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true})
	}
}

func (h *Handler) logoutByAccessToken(w http.ResponseWriter, r *http.Request) {
	uid, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, r, errs.Unauthorized("UNAUTHORIZED", "Authentication required"))
		return
	}
	if err := h.service.Logout(r.Context(), uid); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true})
}
