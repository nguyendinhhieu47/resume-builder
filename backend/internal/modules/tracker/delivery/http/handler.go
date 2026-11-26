package httpdelivery

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type CreateApplicationRequest struct {
	ResumeID       *uuid.UUID      `json:"resumeId"`
	CoverLetterID  *uuid.UUID      `json:"coverLetterId"`
	Company        string          `json:"company"`
	Position       string          `json:"position"`
	Status         string          `json:"status"`
	JobURL         *string         `json:"jobUrl"`
	JobDescription *string         `json:"jobDescription"`
	SalaryRange    *string         `json:"salaryRange"`
	Contacts       json.RawMessage `json:"contacts"`
	Notes          *string         `json:"notes"`
	AppliedAt      *time.Time      `json:"appliedAt"`
	FollowUpAt     *time.Time      `json:"followUpAt"`
}

type UpdateApplicationRequest struct {
	ResumeID       *uuid.UUID      `json:"resumeId"`
	CoverLetterID  *uuid.UUID      `json:"coverLetterId"`
	Company        *string         `json:"company"`
	Position       *string         `json:"position"`
	Status         *string         `json:"status"`
	JobURL         *string         `json:"jobUrl"`
	JobDescription *string         `json:"jobDescription"`
	SalaryRange    *string         `json:"salaryRange"`
	Contacts       json.RawMessage `json:"contacts"`
	Notes          *string         `json:"notes"`
	AppliedAt      *time.Time      `json:"appliedAt"`
	FollowUpAt     *time.Time      `json:"followUpAt"`
}

type ApplicationDTO struct {
	ID             uuid.UUID       `json:"id"`
	UserID         uuid.UUID       `json:"userId"`
	ResumeID       *uuid.UUID      `json:"resumeId,omitempty"`
	CoverLetterID  *uuid.UUID      `json:"coverLetterId,omitempty"`
	Company        string          `json:"company"`
	Position       string          `json:"position"`
	Status         string          `json:"status"`
	JobURL         *string         `json:"jobUrl,omitempty"`
	JobDescription *string         `json:"jobDescription,omitempty"`
	SalaryRange    *string         `json:"salaryRange,omitempty"`
	Contacts       json.RawMessage `json:"contacts"`
	Notes          *string         `json:"notes,omitempty"`
	AppliedAt      *time.Time      `json:"appliedAt,omitempty"`
	FollowUpAt     *time.Time      `json:"followUpAt,omitempty"`
	CreatedAt      time.Time       `json:"createdAt"`
	UpdatedAt      time.Time       `json:"updatedAt"`
}

func toApplicationDTO(a domain.JobApplication) ApplicationDTO {
	return ApplicationDTO{
		ID:             a.ID,
		UserID:         a.UserID,
		ResumeID:       a.ResumeID,
		CoverLetterID:  a.CoverLetterID,
		Company:        a.Company,
		Position:       a.Position,
		Status:         string(a.Status),
		JobURL:         a.JobURL,
		JobDescription: a.JobDescription,
		SalaryRange:    a.SalaryRange,
		Contacts:       a.Contacts,
		Notes:          a.Notes,
		AppliedAt:      a.AppliedAt,
		FollowUpAt:     a.FollowUpAt,
		CreatedAt:      a.CreatedAt,
		UpdatedAt:      a.UpdatedAt,
	}
}

type Handler struct {
	service *app.Service
}

func NewHandler(service *app.Service) *Handler {
	return &Handler{service: service}
}

func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	items, err := h.service.List(r.Context(), uid)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	dtos := make([]ApplicationDTO, len(items))
	for i, item := range items {
		dtos[i] = toApplicationDTO(item)
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"items": dtos})
}

func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	var req CreateApplicationRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	created, err := h.service.Create(r.Context(), domain.NewApplicationParams{
		UserID:         uid,
		ResumeID:       req.ResumeID,
		CoverLetterID:  req.CoverLetterID,
		Company:        req.Company,
		Position:       req.Position,
		Status:         req.Status,
		JobURL:         req.JobURL,
		JobDescription: req.JobDescription,
		SalaryRange:    req.SalaryRange,
		Contacts:       req.Contacts,
		Notes:          req.Notes,
		AppliedAt:      req.AppliedAt,
		FollowUpAt:     req.FollowUpAt,
	}, middleware.IsAnonymousFromContext(r.Context()))
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, toApplicationDTO(created))
}

func (h *Handler) Update(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	appID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil || appID == uuid.Nil {
		httpx.WriteError(w, r, errs.Validation("INVALID_ID", "Invalid application ID"))
		return
	}
	var req UpdateApplicationRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	updated, err := h.service.Update(r.Context(), uid, appID, domain.ApplicationPatch{
		ResumeID:       req.ResumeID,
		CoverLetterID:  req.CoverLetterID,
		Company:        req.Company,
		Position:       req.Position,
		Status:         req.Status,
		JobURL:         req.JobURL,
		JobDescription: req.JobDescription,
		SalaryRange:    req.SalaryRange,
		Contacts:       req.Contacts,
		Notes:          req.Notes,
		AppliedAt:      req.AppliedAt,
		FollowUpAt:     req.FollowUpAt,
	})
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, toApplicationDTO(updated))
}

func (h *Handler) Delete(w http.ResponseWriter, r *http.Request) {
	uid, _ := middleware.UserIDFromContext(r.Context())
	appID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil || appID == uuid.Nil {
		httpx.WriteError(w, r, errs.Validation("INVALID_ID", "Invalid application ID"))
		return
	}
	if err := h.service.Delete(r.Context(), uid, appID); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"success": true})
}
