package httpdelivery

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type CreateDocumentRequest struct {
	DocType        string          `json:"docType"`
	LinkedResumeID *uuid.UUID      `json:"linkedResumeId"`
	Title          string          `json:"title"`
	Slug           string          `json:"slug"`
	TemplateID     string          `json:"templateId"`
	DesignConfig   json.RawMessage `json:"designConfig"`
	Content        json.RawMessage `json:"content"`
}

type UpdateDocumentRequest struct {
	Title             *string         `json:"title"`
	Slug              *string         `json:"slug"`
	TemplateID        *string         `json:"templateId"`
	Status            *string         `json:"status"`
	AtsScore          *int            `json:"atsScore"`
	DesignConfig      json.RawMessage `json:"designConfig"`
	Content           json.RawMessage `json:"content"`
	IsPublic          *bool           `json:"isPublic"`
	SharePassword     *string         `json:"sharePassword"`
	ExpectedUpdatedAt *string         `json:"expectedUpdatedAt,omitempty"`
}

type CreateVersionRequest struct {
	Label *string `json:"label"`
}

type DocumentDTO struct {
	ID               uuid.UUID       `json:"id"`
	UserID           uuid.UUID       `json:"userId"`
	OwnerUsername    string          `json:"ownerUsername,omitempty"`
	DocType          string          `json:"docType"`
	LinkedResumeID   *uuid.UUID      `json:"linkedResumeId,omitempty"`
	Title            string          `json:"title"`
	Slug             string          `json:"slug"`
	TemplateID       string          `json:"templateId"`
	Status           string          `json:"status"`
	AtsScore         *int            `json:"atsScore"`
	DesignConfig     json.RawMessage `json:"designConfig"`
	Content          json.RawMessage `json:"content"`
	IsPublic         bool            `json:"isPublic"`
	HasSharePassword bool            `json:"hasSharePassword"`
	ViewCount        int             `json:"viewCount"`
	DownloadCount    int             `json:"downloadCount"`
	DeletedAt        *time.Time      `json:"deletedAt,omitempty"`
	CreatedAt        time.Time       `json:"createdAt"`
	UpdatedAt        time.Time       `json:"updatedAt"`
}

// DocumentSummaryDTO is the list-view projection: DocumentDTO without content and designConfig.
type DocumentSummaryDTO struct {
	ID               uuid.UUID  `json:"id"`
	UserID           uuid.UUID  `json:"userId"`
	OwnerUsername    string     `json:"ownerUsername,omitempty"`
	DocType          string     `json:"docType"`
	LinkedResumeID   *uuid.UUID `json:"linkedResumeId,omitempty"`
	Title            string     `json:"title"`
	Slug             string     `json:"slug"`
	TemplateID       string     `json:"templateId"`
	Status           string     `json:"status"`
	AtsScore         *int       `json:"atsScore"`
	IsPublic         bool       `json:"isPublic"`
	HasSharePassword bool       `json:"hasSharePassword"`
	ViewCount        int        `json:"viewCount"`
	DownloadCount    int        `json:"downloadCount"`
	DeletedAt        *time.Time `json:"deletedAt,omitempty"`
	CreatedAt        time.Time  `json:"createdAt"`
	UpdatedAt        time.Time  `json:"updatedAt"`
}

// PublicDocumentDTO is what the visitor of a public link gets: what the page shows, and nothing of
// the owner's account or of what they hid.
type PublicDocumentDTO struct {
	ID               uuid.UUID       `json:"id"`
	OwnerUsername    string          `json:"ownerUsername,omitempty"`
	DocType          string          `json:"docType"`
	Title            string          `json:"title"`
	Slug             string          `json:"slug"`
	TemplateID       string          `json:"templateId"`
	DesignConfig     json.RawMessage `json:"designConfig"`
	Content          json.RawMessage `json:"content"`
	IsPublic         bool            `json:"isPublic"`
	HasSharePassword bool            `json:"hasSharePassword"`
	ViewCount        int             `json:"viewCount"`
	CreatedAt        time.Time       `json:"createdAt"`
	UpdatedAt        time.Time       `json:"updatedAt"`
}

type VersionDTO struct {
	ID           uuid.UUID       `json:"id"`
	DocumentID   uuid.UUID       `json:"documentId"`
	Label        *string         `json:"label"`
	TemplateID   string          `json:"templateId"`
	DesignConfig json.RawMessage `json:"designConfig"`
	Content      json.RawMessage `json:"content"`
	CreatedAt    time.Time       `json:"createdAt"`
}

func toDocumentDTO(d domain.Document) DocumentDTO {
	return DocumentDTO{
		ID:               d.ID,
		UserID:           d.UserID,
		OwnerUsername:    d.OwnerUsername,
		DocType:          string(d.DocType),
		LinkedResumeID:   d.LinkedResumeID,
		Title:            d.Title,
		Slug:             d.Slug,
		TemplateID:       d.TemplateID,
		Status:           string(d.Status),
		AtsScore:         d.AtsScore,
		DesignConfig:     d.DesignConfig,
		Content:          d.Content,
		IsPublic:         d.IsPublic,
		HasSharePassword: d.HasSharePassword(),
		ViewCount:        d.ViewCount,
		DownloadCount:    d.DownloadCount,
		DeletedAt:        d.DeletedAt,
		CreatedAt:        d.CreatedAt,
		UpdatedAt:        d.UpdatedAt,
	}
}

func toPublicDocumentDTO(d domain.Document) PublicDocumentDTO {
	content, design := domain.SharedView(d.Content, d.DesignConfig)
	return PublicDocumentDTO{
		ID:               d.ID,
		OwnerUsername:    d.OwnerUsername,
		DocType:          string(d.DocType),
		Title:            d.Title,
		Slug:             d.Slug,
		TemplateID:       d.TemplateID,
		DesignConfig:     design,
		Content:          content,
		IsPublic:         d.IsPublic,
		HasSharePassword: d.HasSharePassword(),
		ViewCount:        d.ViewCount,
		CreatedAt:        d.CreatedAt,
		UpdatedAt:        d.UpdatedAt,
	}
}

func toDocumentSummaryDTO(d domain.Document) DocumentSummaryDTO {
	return DocumentSummaryDTO{
		ID:               d.ID,
		UserID:           d.UserID,
		OwnerUsername:    d.OwnerUsername,
		DocType:          string(d.DocType),
		LinkedResumeID:   d.LinkedResumeID,
		Title:            d.Title,
		Slug:             d.Slug,
		TemplateID:       d.TemplateID,
		Status:           string(d.Status),
		AtsScore:         d.AtsScore,
		IsPublic:         d.IsPublic,
		HasSharePassword: d.HasSharePassword(),
		ViewCount:        d.ViewCount,
		DownloadCount:    d.DownloadCount,
		DeletedAt:        d.DeletedAt,
		CreatedAt:        d.CreatedAt,
		UpdatedAt:        d.UpdatedAt,
	}
}

func toVersionDTO(v domain.DocumentVersion) VersionDTO {
	return VersionDTO{
		ID:           v.ID,
		DocumentID:   v.DocumentID,
		Label:        v.Label,
		TemplateID:   v.TemplateID,
		DesignConfig: v.DesignConfig,
		Content:      v.Content,
		CreatedAt:    v.CreatedAt,
	}
}

// PublicLimiters holds the public share endpoint policies. A nil Store disables them.
type PublicLimiters struct {
	Store         ratelimit.Store
	Read          ratelimit.Policy
	SharePassword ratelimit.Policy
}

type Handler struct {
	service       *app.Service
	publicLimiter PublicLimiters
}

func NewHandler(service *app.Service, limiters ...PublicLimiters) *Handler {
	var lim PublicLimiters
	if len(limiters) > 0 {
		lim = limiters[0]
	}
	return &Handler{
		service:       service,
		publicLimiter: lim,
	}
}

func (h *Handler) ActiveResume(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	doc, err := h.service.GetActiveResume(r.Context(), uid)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, toDocumentDTO(doc))
}

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	trash := r.URL.Query().Get("trash") == "true"
	summary := r.URL.Query().Get("view") == "summary"
	var (
		docs []domain.Document
		err  error
	)
	if summary {
		docs, err = h.service.ListSummaries(r.Context(), uid, trash)
	} else {
		docs, err = h.service.List(r.Context(), uid, trash)
	}
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	var items any
	if summary {
		out := make([]DocumentSummaryDTO, len(docs))
		for i, d := range docs {
			out[i] = toDocumentSummaryDTO(d)
		}
		items = out
	} else {
		out := make([]DocumentDTO, len(docs))
		for i, d := range docs {
			out[i] = toDocumentDTO(d)
		}
		items = out
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"items":    items,
		"total":    len(docs),
		"page":     1,
		"pageSize": len(docs),
	})
}

func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	var req CreateDocumentRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	doc, err := h.service.Create(r.Context(), domain.NewDocumentParams{
		UserID:         uid,
		DocType:        req.DocType,
		LinkedResumeID: req.LinkedResumeID,
		Title:          req.Title,
		Slug:           req.Slug,
		TemplateID:     req.TemplateID,
		DesignConfig:   req.DesignConfig,
		Content:        req.Content,
	}, middleware.IsAnonymousFromContext(r.Context()))
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, toDocumentDTO(doc))
}

type BulkImportRequest struct {
	Items []CreateDocumentRequest `json:"items"`
}

func (h *Handler) Import(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	var req BulkImportRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	params := make([]domain.NewDocumentParams, 0, len(req.Items))
	for _, item := range req.Items {
		params = append(params, domain.NewDocumentParams{
			UserID:         uid,
			DocType:        item.DocType,
			LinkedResumeID: item.LinkedResumeID,
			Title:          item.Title,
			Slug:           item.Slug,
			TemplateID:     item.TemplateID,
			DesignConfig:   item.DesignConfig,
			Content:        item.Content,
		})
	}
	docs, err := h.service.BulkImport(r.Context(), uid, middleware.IsAnonymousFromContext(r.Context()), params)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	items := make([]DocumentDTO, len(docs))
	for i, d := range docs {
		items[i] = toDocumentDTO(d)
	}
	httpx.WriteJSON(w, http.StatusCreated, map[string]any{"items": items})
}

func (h *Handler) Get(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	docID, err := parseUUIDParam(r, "id")
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	doc, err := h.service.Get(r.Context(), uid, docID)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, toDocumentDTO(doc))
}

func (h *Handler) Update(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	docID, err := parseUUIDParam(r, "id")
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	var req UpdateDocumentRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	var expectedUpdatedAt *time.Time
	if req.ExpectedUpdatedAt != nil && *req.ExpectedUpdatedAt != "" {
		parsed, parseErr := time.Parse(time.RFC3339Nano, *req.ExpectedUpdatedAt)
		if parseErr != nil {
			parsed, parseErr = time.Parse(time.RFC3339, *req.ExpectedUpdatedAt)
			if parseErr != nil {
				httpx.WriteError(w, r, errs.Validation("INVALID_TIMESTAMP", "expectedUpdatedAt must be an RFC3339 timestamp"))
				return
			}
		}
		expectedUpdatedAt = &parsed
	}
	doc, err := h.service.Update(r.Context(), uid, docID, app.UpdateCommand{
		Title:             req.Title,
		Slug:              req.Slug,
		TemplateID:        req.TemplateID,
		Status:            req.Status,
		AtsScore:          req.AtsScore,
		DesignConfig:      req.DesignConfig,
		Content:           req.Content,
		IsPublic:          req.IsPublic,
		SharePassword:     req.SharePassword,
		ExpectedUpdatedAt: expectedUpdatedAt,
		IsGuest:           middleware.IsAnonymousFromContext(r.Context()),
	})
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, toDocumentDTO(doc))
}

func (h *Handler) Delete(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	docID, err := parseUUIDParam(r, "id")
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	if err := h.service.SoftDelete(r.Context(), uid, docID); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true})
}

func (h *Handler) Restore(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	docID, err := parseUUIDParam(r, "id")
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	doc, err := h.service.Restore(r.Context(), uid, docID, middleware.IsAnonymousFromContext(r.Context()))
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, toDocumentDTO(doc))
}

func (h *Handler) Duplicate(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	docID, err := parseUUIDParam(r, "id")
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	doc, err := h.service.Duplicate(r.Context(), uid, docID, middleware.IsAnonymousFromContext(r.Context()))
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, toDocumentDTO(doc))
}

func (h *Handler) ListVersions(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	docID, err := parseUUIDParam(r, "id")
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	versions, err := h.service.ListVersions(r.Context(), uid, docID)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	items := make([]VersionDTO, len(versions))
	for i, v := range versions {
		items[i] = toVersionDTO(v)
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *Handler) CreateVersion(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	docID, err := parseUUIDParam(r, "id")
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	var req CreateVersionRequest
	if err := httpx.DecodeOptionalJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	ver, err := h.service.CreateVersion(r.Context(), uid, docID, req.Label)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, toVersionDTO(ver))
}

func (h *Handler) RestoreVersion(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	docID, err1 := parseUUIDParam(r, "id")
	verID, err2 := parseUUIDParam(r, "versionId")
	if err1 != nil {
		httpx.WriteError(w, r, err1)
		return
	}
	if err2 != nil {
		httpx.WriteError(w, r, err2)
		return
	}
	doc, _, err := h.service.RestoreVersion(r.Context(), uid, docID, verID)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, toDocumentDTO(doc))
}

func (h *Handler) GetPublic(w http.ResponseWriter, r *http.Request) {
	username := chi.URLParam(r, "username")
	slug := chi.URLParam(r, "slug")
	ip := ratelimit.ClientIP(r)
	if !h.publicLimiter.Read.Permit(r.Context(), h.publicLimiter.Store, ip) {
		httpx.WriteError(w, r, errs.TooManyRequests("RATE_LIMITED", "Too many requests; please try again later"))
		return
	}
	password := r.Header.Get("X-Share-Password")
	if password != "" {
		if !h.publicLimiter.SharePassword.Permit(r.Context(), h.publicLimiter.Store, ip+":"+username+":"+slug) {
			httpx.WriteError(w, r, errs.TooManyRequests("RATE_LIMITED", "Too many share password attempts; please try again later"))
			return
		}
	}
	doc, err := h.service.GetPublic(r.Context(), username, slug, password)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, toPublicDocumentDTO(doc))
}

func parseUUIDParam(r *http.Request, key string) (uuid.UUID, error) {
	id, err := uuid.Parse(chi.URLParam(r, key))
	if err != nil || id == uuid.Nil {
		return uuid.Nil, errs.Validation("INVALID_ID", "Invalid UUID identifier")
	}
	return id, nil
}
