package httpdelivery

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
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

type ChatRequestDTO struct {
	DocumentID   string                  `json:"documentId"`
	Locale       string                  `json:"locale"`
	Messages     []domain.ChatMessage    `json:"messages"`
	Content      json.RawMessage         `json:"content"`
	DesignConfig json.RawMessage         `json:"designConfig"`
	TemplateID   string                  `json:"templateId"`
	TargetJD     string                  `json:"targetJd"`
	Focus        *domain.FocusContext    `json:"focus,omitempty"`
	PageMetrics  *domain.PageMetrics     `json:"pageMetrics,omitempty"`
	Attachments  []domain.ChatAttachment `json:"attachments,omitempty"`
	Provider     string                  `json:"provider"`
	APIKey       string                  `json:"apiKey"`
	Model        string                  `json:"model"`
	BaseURL      string                  `json:"baseUrl"`
}

type ReviewRequestDTO struct {
	Locale    string          `json:"locale"`
	Content   json.RawMessage `json:"content"`
	TargetJD  string          `json:"targetJd"`
	PageCount int             `json:"pageCount"`
	Provider  string          `json:"provider"`
	APIKey    string          `json:"apiKey"`
	Model     string          `json:"model"`
	BaseURL   string          `json:"baseUrl"`
}

func (h *Handler) Chat(w http.ResponseWriter, r *http.Request) {
	var req ChatRequestDTO
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	if len(req.Messages) == 0 {
		httpx.WriteError(w, r, errs.Validation("EMPTY_MESSAGES", "messages must contain at least one message"))
		return
	}

	flusher, ok := w.(http.Flusher)
	if !ok {
		httpx.WriteError(w, r, errs.Internal("STREAM_UNSUPPORTED", "Streaming is not supported", nil))
		return
	}

	rc := http.NewResponseController(w)
	_ = rc.SetWriteDeadline(time.Time{})

	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache, no-transform")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)
	flusher.Flush()

	_, _ = h.service.Chat(r.Context(), app.ChatCommand{
		DocumentID:   req.DocumentID,
		Locale:       req.Locale,
		Messages:     req.Messages,
		Content:      req.Content,
		DesignConfig: req.DesignConfig,
		TemplateID:   req.TemplateID,
		TargetJD:     req.TargetJD,
		Focus:        req.Focus,
		PageMetrics:  req.PageMetrics,
		Attachments:  req.Attachments,
		Provider:     req.Provider,
		APIKey:       req.APIKey,
		Model:        req.Model,
		BaseURL:      req.BaseURL,
	}, func(ev domain.ChatEvent) {
		raw, err := json.Marshal(ev)
		if err != nil {
			return
		}
		_, _ = w.Write([]byte("data: "))
		_, _ = w.Write(raw)
		_, _ = w.Write([]byte("\n\n"))
		flusher.Flush()
	})
}

func (h *Handler) Review(w http.ResponseWriter, r *http.Request) {
	var req ReviewRequestDTO
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}

	result, err := h.service.Review(r.Context(), app.ReviewCommand{
		Locale:    req.Locale,
		Content:   req.Content,
		TargetJD:  req.TargetJD,
		PageCount: req.PageCount,
		Provider:  req.Provider,
		APIKey:    req.APIKey,
		Model:     req.Model,
		BaseURL:   req.BaseURL,
	})
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}

	httpx.WriteJSON(w, http.StatusOK, result)
}
