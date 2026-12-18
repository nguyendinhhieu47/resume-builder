package httpdelivery

import (
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type CreatePairingRequest struct {
	Name       string     `json:"name"`
	DocumentID *uuid.UUID `json:"documentId,omitempty"`
	Scopes     []string   `json:"scopes,omitempty"`
}

type CreatePATRequest struct {
	Name          string   `json:"name"`
	Scopes        []string `json:"scopes,omitempty"`
	ExpiresInDays *int     `json:"expiresInDays,omitempty"`
}

type TokenDTO struct {
	ID            uuid.UUID  `json:"id"`
	Kind          string     `json:"kind"`
	Name          string     `json:"name"`
	TokenPrefix   string     `json:"tokenPrefix"`
	Scopes        []string   `json:"scopes"`
	DocumentID    *uuid.UUID `json:"documentId,omitempty"`
	ClientName    *string    `json:"clientName,omitempty"`
	LastUsedAt    *time.Time `json:"lastUsedAt,omitempty"`
	ExpiresAt     *time.Time `json:"expiresAt,omitempty"`
	HardExpiresAt *time.Time `json:"hardExpiresAt,omitempty"`
	CreatedAt     time.Time  `json:"createdAt"`
}

type IssuedTokenDTO struct {
	Token    TokenDTO `json:"token"`
	RawToken string   `json:"rawToken"`
}

type AuditLogDTO struct {
	ID         uuid.UUID  `json:"id"`
	TokenID    *uuid.UUID `json:"tokenId,omitempty"`
	ClientName *string    `json:"clientName,omitempty"`
	ToolName   string     `json:"toolName"`
	TargetID   *uuid.UUID `json:"targetId,omitempty"`
	VersionID  *uuid.UUID `json:"versionId,omitempty"`
	Status     string     `json:"status"`
	CreatedAt  time.Time  `json:"createdAt"`
}

func toTokenDTO(t domain.AgentToken) TokenDTO {
	return TokenDTO{
		ID:            t.ID,
		Kind:          string(t.Kind),
		Name:          t.Name,
		TokenPrefix:   t.TokenPrefix,
		Scopes:        t.Scopes,
		DocumentID:    t.DocumentID,
		ClientName:    t.ClientName,
		LastUsedAt:    t.LastUsedAt,
		ExpiresAt:     t.ExpiresAt,
		HardExpiresAt: t.HardExpiresAt,
		CreatedAt:     t.CreatedAt,
	}
}

func toAuditDTO(a domain.AuditLog) AuditLogDTO {
	return AuditLogDTO{
		ID:         a.ID,
		TokenID:    a.TokenID,
		ClientName: a.ClientName,
		ToolName:   a.ToolName,
		TargetID:   a.TargetID,
		VersionID:  a.VersionID,
		Status:     a.Status,
		CreatedAt:  a.CreatedAt,
	}
}

type Handler struct {
	service *app.Service
}

func NewHandler(service *app.Service) *Handler {
	return &Handler{service: service}
}

func (h *Handler) CreatePairing(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	var req CreatePairingRequest
	if err := httpx.DecodeOptionalJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	issued, err := h.service.CreatePairing(r.Context(), uid, middleware.IsAnonymousFromContext(r.Context()), app.CreatePairingCommand{
		Name:       req.Name,
		DocumentID: req.DocumentID,
		Scopes:     req.Scopes,
	})
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, IssuedTokenDTO{
		Token:    toTokenDTO(issued.Token),
		RawToken: issued.RawToken,
	})
}

func (h *Handler) ListPairings(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	items, err := h.service.ListPairings(r.Context(), uid)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	dtos := make([]TokenDTO, len(items))
	for i, item := range items {
		dtos[i] = toTokenDTO(item)
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": dtos})
}

func (h *Handler) RevokePairing(w http.ResponseWriter, r *http.Request) {
	h.revoke(w, r)
}

func (h *Handler) CreatePAT(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	var req CreatePATRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	issued, err := h.service.CreatePAT(r.Context(), uid, middleware.IsAnonymousFromContext(r.Context()), app.CreatePATCommand{
		Name:          req.Name,
		Scopes:        req.Scopes,
		ExpiresInDays: req.ExpiresInDays,
	})
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, IssuedTokenDTO{
		Token:    toTokenDTO(issued.Token),
		RawToken: issued.RawToken,
	})
}

func (h *Handler) ListPATs(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	items, err := h.service.ListPATs(r.Context(), uid)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	dtos := make([]TokenDTO, len(items))
	for i, item := range items {
		dtos[i] = toTokenDTO(item)
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": dtos})
}

func (h *Handler) RevokePAT(w http.ResponseWriter, r *http.Request) {
	h.revoke(w, r)
}

func (h *Handler) ListActivity(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	q := r.URL.Query()
	rawSince := strings.TrimSpace(q.Get("since"))
	limit := 30
	if rawLimit := strings.TrimSpace(q.Get("limit")); rawLimit != "" {
		n, convErr := strconv.Atoi(rawLimit)
		if convErr != nil || n < 1 || n > 100 {
			httpx.WriteError(w, r, errs.Validation("INVALID_LIMIT", "limit must be between 1 and 100"))
			return
		}
		limit = n
	}

	var (
		logs []domain.AuditLog
		err  error
	)
	if rawSince == "" {
		logs, err = h.service.ListAuditLogs(r.Context(), uid, limit)
	} else {
		since, parseErr := time.Parse(time.RFC3339Nano, rawSince)
		if parseErr != nil {
			httpx.WriteError(w, r, errs.Validation("INVALID_SINCE", "since must be an RFC3339 timestamp"))
			return
		}
		logs, err = h.service.ListAuditLogsSince(r.Context(), uid, since, limit)
	}
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	dtos := make([]AuditLogDTO, len(logs))
	for i, l := range logs {
		dtos[i] = toAuditDTO(l)
	}
	resp := map[string]any{"items": dtos}
	// cursor is always server-derived (never the client clock): the newest
	// returned entry, else the request's since, else the server's current time.
	cursor := time.Now().UTC().Format(time.RFC3339Nano)
	switch {
	case len(logs) > 0 && rawSince != "":
		cursor = logs[len(logs)-1].CreatedAt.UTC().Format(time.RFC3339Nano)
	case len(logs) > 0:
		cursor = logs[0].CreatedAt.UTC().Format(time.RFC3339Nano) // newest first
	case rawSince != "":
		cursor = rawSince
	}
	resp["cursor"] = cursor
	if rawSince != "" {
		resp["nextSince"] = cursor
	}
	httpx.WriteJSON(w, http.StatusOK, resp)
}

func (h *Handler) revoke(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	tokenID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil || tokenID == uuid.Nil {
		httpx.WriteError(w, r, errs.Validation("INVALID_ID", "Invalid token ID"))
		return
	}
	if err := h.service.RevokeToken(r.Context(), uid, tokenID); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true})
}
