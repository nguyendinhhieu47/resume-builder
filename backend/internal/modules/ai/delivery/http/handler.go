package httpdelivery

import (
	"net/http"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
)

type AssistRequestDTO struct {
	Action         string `json:"action"`
	Text           string `json:"text"`
	JobDescription string `json:"jobDescription"`
	RoleTitle      string `json:"roleTitle"`
	Company        string `json:"company"`
	CandidateName  string `json:"candidateName"`
	Provider       string `json:"provider"`
	APIKey         string `json:"apiKey"`
	Model          string `json:"model"`
	BaseURL        string `json:"baseUrl"`
}

type AssistResponseDTO struct {
	Result   string   `json:"result"`
	Variants []string `json:"variants,omitempty"`
	Provider string   `json:"provider"`
}

type Handler struct {
	service *app.Service
}

func NewHandler(service *app.Service) *Handler {
	return &Handler{service: service}
}

func (h *Handler) Assist(w http.ResponseWriter, r *http.Request) {
	var req AssistRequestDTO
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}

	suggestion, err := h.service.Assist(r.Context(), app.AssistCommand{
		Spec: domain.AssistSpec{
			Action:         req.Action,
			Text:           req.Text,
			JobDescription: req.JobDescription,
			RoleTitle:      req.RoleTitle,
			Company:        req.Company,
			CandidateName:  req.CandidateName,
		},
		Provider: req.Provider,
		APIKey:   req.APIKey,
		Model:    req.Model,
		BaseURL:  req.BaseURL,
	})
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}

	httpx.WriteJSON(w, http.StatusOK, AssistResponseDTO{
		Result:   suggestion.Result,
		Variants: suggestion.Variants,
		Provider: suggestion.Provider,
	})
}
