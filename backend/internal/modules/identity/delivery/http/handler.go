package httpdelivery

import (
	"net/http"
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
}

type LoginRequest struct {
	Email      string `json:"email"`
	Password   string `json:"password"`
	MergeGuest *bool  `json:"mergeGuest,omitempty"`
}

type RefreshRequest struct {
	RefreshToken string `json:"refreshToken"`
}

type UserDTO struct {
	ID          uuid.UUID `json:"id"`
	Email       string    `json:"email"`
	Username    string    `json:"username"`
	Name        string    `json:"name"`
	Role        string    `json:"role"`
	IsAnonymous bool      `json:"isAnonymous"`
	AvatarURL   *string   `json:"avatarUrl"`
	TotpEnabled bool      `json:"totpEnabled"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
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

func toUserDTO(u domain.User) UserDTO {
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
	}
}

type Handler struct {
	service      *app.Service
	jwtSecret    string
	guestLimiter *ratelimit.Limiter
}

func NewHandler(service *app.Service, jwtSecret string, guestLimiter ...*ratelimit.Limiter) *Handler {
	var lim *ratelimit.Limiter
	if len(guestLimiter) > 0 {
		lim = guestLimiter[0]
	}
	return &Handler{
		service:      service,
		jwtSecret:    jwtSecret,
		guestLimiter: lim,
	}
}

func (h *Handler) Routes() chi.Router {
	r := chi.NewRouter()
	r.Post("/guest", h.Guest)
	r.With(middleware.OptionalAuth(h.jwtSecret)).Post("/register", h.Register)
	r.With(middleware.OptionalAuth(h.jwtSecret)).Post("/login", h.Login)
	r.Post("/refresh", h.Refresh)
	r.With(middleware.RequireAuth(h.jwtSecret)).Get("/me", h.Me)
	r.With(middleware.RequireAuth(h.jwtSecret)).Get("/guest/summary", h.GuestSummary)
	return r
}

func (h *Handler) Guest(w http.ResponseWriter, r *http.Request) {
	if h.guestLimiter != nil && !h.guestLimiter.Allow(ratelimit.ClientIP(r)) {
		httpx.WriteError(w, r, errs.TooManyRequests("RATE_LIMITED", "Too many guest sessions created from this IP; please try again later"))
		return
	}
	session, err := h.service.StartGuest(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, AuthResponseDTO{
		AccessToken:  session.AccessToken,
		RefreshToken: session.RefreshToken,
		User:         toUserDTO(session.User),
	})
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
	})
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, AuthResponseDTO{
		AccessToken:  session.AccessToken,
		RefreshToken: session.RefreshToken,
		User:         toUserDTO(session.User),
	})
}

func (h *Handler) Login(w http.ResponseWriter, r *http.Request) {
	var req LoginRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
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
	httpx.WriteJSON(w, http.StatusOK, AuthResponseDTO{
		AccessToken:  session.AccessToken,
		RefreshToken: session.RefreshToken,
		User:         toUserDTO(session.User),
	})
}

func (h *Handler) Refresh(w http.ResponseWriter, r *http.Request) {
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
	httpx.WriteJSON(w, http.StatusOK, AuthResponseDTO{
		AccessToken:  session.AccessToken,
		RefreshToken: session.RefreshToken,
		User:         toUserDTO(session.User),
	})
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
	httpx.WriteJSON(w, http.StatusOK, toUserDTO(user))
}
