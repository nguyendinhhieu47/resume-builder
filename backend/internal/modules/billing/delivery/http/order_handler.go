package httpdelivery

import (
	"context"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type orderService interface {
	Shop(ctx context.Context) (app.Shop, error)
	CreateOrder(ctx context.Context, userID uuid.UUID, packID string) (app.OrderView, bool, error)
	Order(ctx context.Context, userID, id uuid.UUID) (app.OrderView, error)
}

type PackDTO struct {
	ID       string `json:"id"`
	PriceVND int64  `json:"priceVnd"`
	Credits  int    `json:"credits"`
}

type ShopDTO struct {
	Configured   bool       `json:"configured"`
	Unlimited    bool       `json:"unlimited"`
	Selling      bool       `json:"selling"`
	ResumesAt    *time.Time `json:"resumesAt"`
	SupportEmail *string    `json:"supportEmail"`
	Packs        []PackDTO  `json:"packs"`
	// Donation is null when the owner has not set an account.
	Donation *DonationDTO `json:"donation"`
}

type DonationDTO struct {
	Bank    string `json:"bank"`
	Account string `json:"account"`
	Holder  string `json:"holder"`
	QRURL   string `json:"qrUrl"`
}

type CreateOrderRequest struct {
	Pack string `json:"pack"`
}

type BankDTO struct {
	Name    string `json:"name"`
	Account string `json:"account"`
	Holder  string `json:"holder"`
	QRURL   string `json:"qrUrl"`
}

type OrderDTO struct {
	ID             string    `json:"id"`
	Code           string    `json:"code"`
	Pack           string    `json:"pack"`
	PriceVND       int64     `json:"priceVnd"`
	Credits        int       `json:"credits"`
	State          string    `json:"state"`
	ReceivedVND    int64     `json:"receivedVnd"`
	MissingVND     int64     `json:"missingVnd"`
	ExpiresAt      time.Time `json:"expiresAt"`
	CreditsGranted int       `json:"creditsGranted"`
	// The money that was paid back, not part of receivedVnd, and the credits in
	// creditsGranted that it had bought.
	RefundedVND     int64    `json:"refundedVnd"`
	CreditsRefunded int      `json:"creditsRefunded"`
	Bank            *BankDTO `json:"bank"`
	SupportEmail    *string  `json:"supportEmail"`
}

func toOrderDTO(o app.OrderView) OrderDTO {
	dto := OrderDTO{
		ID:              o.ID.String(),
		Code:            o.Code,
		Pack:            string(o.Pack),
		PriceVND:        o.PriceVND,
		Credits:         o.Credits,
		State:           string(o.State),
		ReceivedVND:     o.ReceivedVND,
		MissingVND:      o.MissingVND,
		ExpiresAt:       o.ExpiresAt().UTC(),
		CreditsGranted:  o.CreditsGranted,
		RefundedVND:     o.RefundedVND,
		CreditsRefunded: o.CreditsRefunded,
		SupportEmail:    orNull(o.SupportEmail),
	}
	if o.Bank.Number != "" {
		dto.Bank = &BankDTO{Name: o.Bank.Bank, Account: o.Bank.Number, Holder: o.Bank.Holder, QRURL: o.QRImageURL}
	}
	return dto
}

// Packs needs no session: the pricing page is public.
func (h *Handler) Packs(w http.ResponseWriter, r *http.Request) {
	shop, err := h.service.Shop(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	dto := ShopDTO{
		Configured:   shop.Configured,
		Unlimited:    shop.Unlimited,
		Selling:      shop.Selling,
		SupportEmail: orNull(shop.SupportEmail),
		Packs:        make([]PackDTO, len(shop.Packs)),
	}
	if shop.ResumesAt != nil {
		at := shop.ResumesAt.UTC()
		dto.ResumesAt = &at
	}
	if d := shop.Donation; d.Number != "" {
		dto.Donation = &DonationDTO{Bank: d.Bank, Account: d.Number, Holder: d.Holder, QRURL: d.QRImageURL(0, domain.DonationText)}
	}
	for i, p := range shop.Packs {
		dto.Packs[i] = PackDTO{ID: string(p.ID), PriceVND: p.PriceVND, Credits: p.Credits}
	}
	httpx.WriteJSON(w, http.StatusOK, dto)
}

// CreateOrder answers 201 for a new order and 200 for one that was open already.
func (h *Handler) CreateOrder(w http.ResponseWriter, r *http.Request) {
	uid, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, r, errNoSession())
		return
	}
	var req CreateOrderRequest
	if err := httpx.DecodeJSON(w, r, &req); err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	order, created, err := h.service.CreateOrder(r.Context(), uid, req.Pack)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	status := http.StatusOK
	if created {
		status = http.StatusCreated
	}
	httpx.WriteJSON(w, status, toOrderDTO(order))
}

func (h *Handler) Order(w http.ResponseWriter, r *http.Request) {
	uid, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, r, errNoSession())
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.WriteError(w, r, errs.NotFound(domain.CodeOrderNotFound, "There is no such order"))
		return
	}
	order, err := h.service.Order(r.Context(), uid, id)
	if err != nil {
		httpx.WriteError(w, r, err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, toOrderDTO(order))
}
