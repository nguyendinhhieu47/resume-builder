package httpdelivery

import (
	"context"
	"net/http"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type creditService interface {
	Overview(ctx context.Context, userID uuid.UUID, clientIP string) (app.Overview, error)
	History(ctx context.Context, userID uuid.UUID, before int64) (app.HistoryPage, error)
}

type service interface {
	creditService
	orderService
}

type Handler struct {
	service service
}

func NewHandler(service service) *Handler {
	return &Handler{service: service}
}

type CreditsDTO struct {
	Configured      bool       `json:"configured"`
	Available       bool       `json:"available"`
	Reason          *string    `json:"reason"`
	Free            int        `json:"free"`
	Paid            int        `json:"paid"`
	Next            *string    `json:"next"`
	TrialExhausted  bool       `json:"trialExhausted"`
	TrialPending    bool       `json:"trialPending"`
	TrialUsedBefore bool       `json:"trialUsedBefore"`
	ResumesAt       *time.Time `json:"resumesAt"`
	Unlimited       bool       `json:"unlimited"`
}

type HistoryItemDTO struct {
	ID        string    `json:"id"`
	Reason    string    `json:"reason"`
	Kind      string    `json:"kind"`
	Delta     int       `json:"delta"`
	CreatedAt time.Time `json:"createdAt"`
	Pack      *string   `json:"pack"`
	OrderCode *string   `json:"orderCode"`
	Feature   *string   `json:"feature"`
}

type HistoryDTO struct {
	Items      []HistoryItemDTO `json:"items"`
	NextCursor *string          `json:"nextCursor"`
}

// orNull makes an empty value null in the answer.
func orNull[T ~string](v T) *string {
	if v == "" {
		return nil
	}
	s := string(v)
	return &s
}

func toHistoryItemDTO(item domain.HistoryItem) HistoryItemDTO {
	return HistoryItemDTO{
		ID:        strconv.FormatInt(item.ID, 10),
		Reason:    string(item.Reason),
		Kind:      string(item.Kind),
		Delta:     item.Delta,
		CreatedAt: item.At.UTC(),
		Pack:      orNull(item.Pack),
		OrderCode: orNull(item.OrderCode),
		Feature:   orNull(item.Feature),
	}
}

func errNoSession() error {
	return errs.Unauthorized("UNAUTHORIZED", "Authentication required")
}

func (h *Handler) Credits(w http.ResponseWriter, r *http.Request) {
	uid, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, r, errNoSession())
		return
	}
	o, err := h.service.Overview(r.Context(), uid, ratelimit.ClientIP(r))
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, CreditsDTO{
		Configured:      o.Configured,
		Available:       o.Available,
		Reason:          orNull(o.Reason),
		Free:            o.Free,
		Paid:            o.Paid,
		Next:            orNull(o.Next),
		TrialExhausted:  o.TrialExhausted,
		TrialPending:    o.TrialPending,
		TrialUsedBefore: o.TrialUsedBefore,
		ResumesAt:       o.ResumesAt,
		Unlimited:       o.Unlimited,
	})
}

func (h *Handler) History(w http.ResponseWriter, r *http.Request) {
	uid, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, r, errNoSession())
		return
	}
	var before int64
	if raw := r.URL.Query().Get("cursor"); raw != "" {
		var err error
		if before, err = strconv.ParseInt(raw, 10, 64); err != nil || before < 1 {
			httpx.WriteError(w, r, errs.Validation("INVALID_CURSOR", "Invalid cursor"))
			return
		}
	}
	page, err := h.service.History(r.Context(), uid, before)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	dto := HistoryDTO{Items: make([]HistoryItemDTO, len(page.Items))}
	for i, item := range page.Items {
		dto.Items[i] = toHistoryItemDTO(item)
	}
	if page.Next > 0 {
		next := strconv.FormatInt(page.Next, 10)
		dto.NextCursor = &next
	}
	httpx.WriteJSON(w, http.StatusOK, dto)
}
