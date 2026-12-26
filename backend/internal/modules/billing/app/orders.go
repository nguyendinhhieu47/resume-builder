package app

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// Shop is what everybody can see about buying credits.
type Shop struct {
	// Configured and Unlimited are what a visitor without a session has to know
	// before being invited to register for EzCV AI.
	Configured, Unlimited bool
	Selling               bool
	// ResumesAt is when selling starts again by itself; nil when that is unknown.
	ResumesAt    *time.Time
	SupportEmail string
	Packs        []domain.Pack
	// Donation is empty when the owner has not set an account.
	Donation domain.BankAccount
}

func (s *Service) Shop(ctx context.Context) (Shop, error) {
	selling, resumesAt, err := s.selling(ctx, s.now())
	if err != nil {
		return Shop{}, err
	}
	return Shop{
		Configured:   s.settings.Configured,
		Unlimited:    s.settings.Unlimited,
		Selling:      selling,
		ResumesAt:    resumesAt,
		SupportEmail: s.settings.SupportEmail,
		Packs:        domain.Packs(),
		Donation:     s.settings.Donation,
	}, nil
}

// selling is false while the owner has stopped it, or something is missing that
// a buyer relies on: a way to pay, the AI itself, or a way for the owner to
// learn about problems. It pauses with EzCV AI when the month's budget is used up.
func (s *Service) selling(ctx context.Context, now time.Time) (bool, *time.Time, error) {
	if s.settings.SalesPaused || s.settings.Payment.Number == "" || !s.settings.Configured || s.settings.Unlimited ||
		s.settings.SupportEmail == "" || !s.Owner.Enabled() {
		return false, nil, nil
	}
	month, err := s.Budget.Month(ctx, domain.MonthOf(now))
	if err != nil {
		return false, nil, err
	}
	if !month.Fits(domain.KindPaid.Cost(domain.ReserveMicros), s.settings.Budget) {
		resumesAt := domain.NextMonth(now)
		return false, &resumesAt, nil
	}
	return true, nil, nil
}

// OrderView is an order as its buyer sees it.
type OrderView struct {
	domain.Order
	State                   domain.OrderState
	ReceivedVND, MissingVND int64
	CreditsGranted          int
	// RefundedVND is what was paid back, not part of ReceivedVND, and
	// CreditsRefunded the part of CreditsGranted that this money had bought.
	RefundedVND     int64
	CreditsRefunded int
	Bank            domain.BankAccount
	QRImageURL      string
	SupportEmail    string
}

func (s *Service) view(o domain.Order, received domain.Received, now time.Time) OrderView {
	v := OrderView{
		Order: o, ReceivedVND: received.VND, CreditsGranted: received.Credits,
		RefundedVND: received.RefundedVND, CreditsRefunded: received.RefundedCredits,
		Bank: s.settings.Payment, QRImageURL: s.settings.Payment.QRImageURL(o.PriceVND, o.Code),
		SupportEmail: s.settings.SupportEmail,
	}
	v.State, v.MissingVND = o.Progress(received, now)
	return v
}

// CreateOrder opens an order, or gives the one the person has open for this
// pack; the bool is whether it is new.
func (s *Service) CreateOrder(ctx context.Context, userID uuid.UUID, packID string) (OrderView, bool, error) {
	now := s.now()
	pack, ok := domain.PackByID(packID)
	if !ok {
		return OrderView{}, false, errs.Unprocessable(domain.CodePackUnknown, "There is no such pack")
	}
	selling, resumesAt, err := s.selling(ctx, now)
	if err != nil {
		return OrderView{}, false, err
	}
	if !selling {
		return OrderView{}, false, domain.SalesClosed(resumesAt)
	}
	account, err := s.Accounts.Status(ctx, userID)
	if err != nil {
		return OrderView{}, false, err
	}
	if refusal := account.Refusal(); refusal != nil {
		return OrderView{}, false, refusal
	}

	var order domain.Order
	var created bool
	err = s.UoW.WithinTransaction(ctx, func(txCtx context.Context) error {
		// One purchase of a person at a time, so that a double click finds the
		// first order and the daily limit holds.
		if _, err := s.Credits.LockAccount(txCtx, userID); err != nil {
			return err
		}
		open, found, err := s.Orders.Reusable(txCtx, userID, pack.ID, now.Add(-domain.OrderWait))
		if err != nil {
			return err
		}
		if found {
			order = open
			return nil
		}
		today, err := s.Orders.CountSince(txCtx, userID, domain.StartOfDay(now))
		if err != nil {
			return err
		}
		if today >= domain.MaxOrdersPerDay {
			e := errs.TooManyRequests(domain.CodeTooManyOrders, "Too many orders today; please try again tomorrow")
			e.Meta = map[string]any{"resumesAt": domain.NextDay(now)}
			return e
		}
		order = domain.Order{
			ID: uuid.New(), UserID: &userID, Code: domain.NewOrderCode(), Pack: pack.ID,
			PriceVND: pack.PriceVND, Credits: pack.Credits, CreatedAt: now,
		}
		created = true
		return s.Orders.Create(txCtx, order)
	})
	if err != nil {
		return OrderView{}, false, err
	}
	return s.view(order, domain.Received{}, now), created, nil
}

// Order is NotFound for everybody but its buyer.
func (s *Service) Order(ctx context.Context, userID, id uuid.UUID) (OrderView, error) {
	order, received, err := s.Orders.Get(ctx, userID, id)
	if err != nil {
		return OrderView{}, err
	}
	return s.view(order, received, s.now()), nil
}
