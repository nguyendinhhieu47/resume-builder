package httpdelivery

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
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
	// Credit is what became of the credit; only for the provider "ezcv".
	Credit domain.CreditOutcome `json:"credit,omitempty"`
	// Notices says what is missing; only for the provider "ezcv".
	Notices []domain.Notice `json:"notices,omitempty"`
}

type Handler struct {
	service *app.Service
	// eventTimeout is how long one event of a chat may take to be sent. Someone
	// who keeps the connection open without reading must not hold up the
	// settlement.
	eventTimeout time.Duration
}

func NewHandler(service *app.Service) *Handler {
	return &Handler{service: service, eventTimeout: 15 * time.Second}
}

func (h *Handler) Assist(w http.ResponseWriter, r *http.Request) {
	var req AssistRequestDTO
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	allowSlowAnswer(w)

	suggestion, err := h.service.Assist(r.Context(), app.AssistCommand{
		UserID: callerID(r),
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
		Credit:   suggestion.Credit,
		Notices:  suggestion.Notices,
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

	if _, ok := w.(http.Flusher); !ok {
		httpx.WriteError(w, r, errs.Internal("STREAM_UNSUPPORTED", "Streaming is not supported", nil))
		return
	}

	stream := &eventStream{w: w, rc: http.NewResponseController(w), timeout: h.eventTimeout}
	_, err := h.service.Chat(r.Context(), app.ChatCommand{
		UserID:       callerID(r),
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
	}, stream.send)
	if err != nil && !stream.open {
		httpx.WriteError(w, r, err)
	}
}

// eventStream is a stream of server-sent events. It opens with the first one,
// so that a request refused before that gets an ordinary error.
type eventStream struct {
	w       http.ResponseWriter
	rc      *http.ResponseController
	timeout time.Duration
	open    bool
}

func (s *eventStream) send(ev domain.ChatEvent) error {
	raw, err := json.Marshal(ev)
	if err != nil {
		return err
	}
	_ = s.rc.SetWriteDeadline(time.Now().Add(s.timeout))
	if !s.open {
		s.open = true
		s.w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
		s.w.Header().Set("Cache-Control", "no-cache, no-transform")
		s.w.Header().Set("Connection", "keep-alive")
		s.w.Header().Set("X-Accel-Buffering", "no")
		s.w.WriteHeader(http.StatusOK)
	}
	if _, err := fmt.Fprintf(s.w, "data: %s\n\n", raw); err != nil {
		return err
	}
	// A failed flush also ends the request's context.
	if err := s.rc.Flush(); err != nil {
		return err
	}
	// Lifted at once: a deadline that has passed cannot be extended, and the
	// next event may be a while.
	_ = s.rc.SetWriteDeadline(time.Time{})
	return nil
}

// slowAnswerTimeout covers the longest wait for the AI on an ordinary request.
// The server's own limit for writing is shorter: an answer that came later would
// be paid for and lost.
const slowAnswerTimeout = 3 * time.Minute

func allowSlowAnswer(w http.ResponseWriter) {
	_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(slowAnswerTimeout))
}

func callerID(r *http.Request) uuid.UUID {
	id, _ := middleware.UserIDFromContext(r.Context())
	return id
}

func (h *Handler) Review(w http.ResponseWriter, r *http.Request) {
	var req ReviewRequestDTO
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}

	allowSlowAnswer(w)

	result, err := h.service.Review(r.Context(), app.ReviewCommand{
		UserID:    callerID(r),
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
