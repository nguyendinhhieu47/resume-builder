package app

import (
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func (b *bench) buy(id uuid.UUID, pack string) OrderView {
	b.t.Helper()
	o, _, err := b.CreateOrder(b.t.Context(), id, pack)
	if err != nil {
		b.t.Fatalf("CreateOrder: %v", err)
	}
	return o
}

func (b *bench) order(user, id uuid.UUID) OrderView {
	b.t.Helper()
	o, err := b.Order(b.t.Context(), user, id)
	if err != nil {
		b.t.Fatalf("Order: %v", err)
	}
	return o
}

func (b *bench) noOrder(id uuid.UUID, pack, code string, kind errs.Kind) *errs.Error {
	b.t.Helper()
	before := len(b.store.orders)
	_, _, err := b.CreateOrder(b.t.Context(), id, pack)
	e, ok := errs.As(err)
	if !ok || e.Code != code || e.Kind != kind || len(b.store.orders) != before {
		b.t.Fatalf("CreateOrder = %v, want %s", err, code)
	}
	return e
}

func TestCreateOrder(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "small")
	if o.State != domain.OrderWaiting || o.PriceVND != 25_000 || o.Credits != 30 || o.MissingVND != 25_000 || o.ReceivedVND != 0 ||
		!o.ExpiresAt().Equal(b.clock.Add(30*time.Minute)) || o.Bank.Number != "0123456789" || o.SupportEmail != "help@ezcv.test" ||
		o.QRImageURL != o.Bank.QRImageURL(25_000, o.Code) {
		t.Fatalf("order = %+v", o)
	}
	if again := b.order(id, o.ID); again.Code != o.Code || again.State != domain.OrderWaiting {
		t.Fatalf("read again = %+v", again)
	}
	for name, ids := range map[string][2]uuid.UUID{"somebody else": {b.person(0, 0), o.ID}, "unknown": {id, uuid.New()}} {
		if _, err := b.Order(t.Context(), ids[0], ids[1]); !errs.IsKind(err, errs.KindNotFound) {
			t.Errorf("%s: %v", name, err)
		}
	}
}

func TestCreateOrder_ReusesAnUntouchedOne(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	first := b.buy(id, "small")
	b.clock = b.clock.Add(29 * time.Minute)
	if o, created, err := b.CreateOrder(t.Context(), id, "small"); err != nil || created || o.ID != first.ID {
		t.Fatalf("after 29 minutes: %+v, new %v, %v", o, created, err)
	}
	if o := b.buy(id, "medium"); o.ID == first.ID || o.PriceVND != 59_000 {
		t.Fatalf("another pack: %+v", o)
	}
	if o := b.buy(b.person(0, 0), "small"); o.ID == first.ID {
		t.Fatal("somebody else got the same order")
	}
	b.clock = b.clock.Add(time.Minute)
	second := b.buy(id, "small")
	if second.ID == first.ID {
		t.Fatal("reused after 30 minutes")
	}
	// Money came for it, enough or not: the next purchase is another one.
	b.receive(b.transfer("1", 10_000, second.Code))
	third := b.buy(id, "small")
	b.receive(b.transfer("2", 25_000, third.Code))
	if fourth := b.buy(id, "small"); third.ID == second.ID || fourth.ID == third.ID {
		t.Fatal("reused an order that money came for")
	}
}

func TestCreateOrder_TwentyADay(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	open := func() { // orders nobody can reuse
		b.clock = b.clock.Add(30 * time.Minute)
		b.buy(id, "small")
	}
	for range 20 {
		open()
	}
	last := b.clock
	if o := b.buy(id, "small"); !o.CreatedAt.Equal(last) {
		t.Fatal("reusing the last one must still work")
	}
	b.clock = b.clock.Add(30 * time.Minute)
	e := b.noOrder(id, "small", "TOO_MANY_ORDERS", errs.KindTooManyRequests)
	midnight := time.Date(2026, 12, 25, 17, 0, 0, 0, time.UTC)
	if at, _ := e.Meta["resumesAt"].(time.Time); !at.Equal(midnight) {
		t.Fatalf("meta = %v", e.Meta)
	}
	b.buy(b.person(0, 0), "small")
	b.clock = midnight
	b.buy(id, "small")
}

func TestCreateOrder_WhoMayBuy(t *testing.T) {
	b := newBench(t)
	_ = b.noOrder(uuid.New(), "small", "REGISTRATION_REQUIRED", errs.KindForbidden)
	unconfirmed := uuid.New()
	b.people[unconfirmed] = domain.AccountStatus{Registered: true}
	_ = b.noOrder(unconfirmed, "small", "EMAIL_NOT_VERIFIED", errs.KindForbidden)
	for _, pack := range []string{"", "Small", "huge"} {
		_ = b.noOrder(b.person(0, 0), pack, "PACK_UNKNOWN", errs.KindUnprocessable)
	}
}

// The account for donations does not depend on whether anything is for sale.
func TestShop_Donation(t *testing.T) {
	account := domain.BankAccount{Bank: "MBBank", Number: "0123456789", Holder: "NGUYEN VAN A"}
	for name, change := range map[string]func(*Settings){
		"open":            func(*Settings) {},
		"no bank account": func(s *Settings) { s.Payment = domain.BankAccount{} },
		"no AI key":       func(s *Settings) { s.Configured = false },
		"no address":      func(s *Settings) { s.SupportEmail = "" },
	} {
		with := newBench(t, change, func(s *Settings) { s.Donation = account })
		if s, err := with.Shop(t.Context()); err != nil || s.Donation != account {
			t.Errorf("%s: %+v, %v", name, s.Donation, err)
		}
		if s, err := newBench(t, change).Shop(t.Context()); err != nil || s.Donation != (domain.BankAccount{}) {
			t.Errorf("%s, not set up: %+v, %v", name, s.Donation, err)
		}
	}
}

func TestSelling(t *testing.T) {
	shop := func(b *bench) Shop {
		t.Helper()
		s, err := b.Shop(t.Context())
		if err != nil || len(s.Packs) != 3 {
			t.Fatalf("Shop = %+v, %v", s, err)
		}
		return s
	}
	b := newBench(t)
	if s := shop(b); !s.Selling || s.ResumesAt != nil || s.SupportEmail != "help@ezcv.test" || !s.Configured || s.Unlimited {
		t.Fatalf("open: %+v", s)
	}

	for name, off := range map[string]*bench{
		"no bank account": newBench(t, func(s *Settings) { s.Payment = domain.BankAccount{} }),
		"no AI key":       newBench(t, func(s *Settings) { s.Configured = false }),
		"no address":      newBench(t, func(s *Settings) { s.SupportEmail = "" }),
		"unlimited":       newBench(t, func(s *Settings) { s.Unlimited = true }),
		"no email":        func() *bench { b := newBench(t); b.owner.disabled = true; return b }(),
	} {
		if s := shop(off); s.Selling || s.ResumesAt != nil {
			t.Errorf("%s: %+v", name, s)
		}
		if s := shop(off); s.Configured != (name != "no AI key") || s.Unlimited != (name == "unlimited") {
			t.Errorf("%s: %+v", name, s)
		}
		if e := off.noOrder(off.person(0, 0), "small", "SALES_CLOSED", errs.KindUnavailable); len(e.Meta) != 0 {
			t.Errorf("%s: meta %v", name, e.Meta)
		}
	}

	// Stopped by the owner: nothing new, and what was ordered goes on.
	stopped := newBench(t)
	buyer := stopped.person(0, 0)
	ordered, unseen := stopped.buy(buyer, "small"), stopped.buy(buyer, "medium")
	stopped.settings.SalesPaused = true
	if s := shop(stopped); s.Selling || s.ResumesAt != nil || !s.Configured {
		t.Fatalf("stopped: %+v", s)
	}
	_ = stopped.noOrder(buyer, "small", "SALES_CLOSED", errs.KindUnavailable)
	if o := stopped.order(buyer, ordered.ID); o.State != domain.OrderWaiting || o.Bank.Number == "" {
		t.Fatalf("order while stopped = %+v", o)
	}
	stopped.list.transfers = []domain.Transfer{stopped.transfer("2", 59_000, unseen.Code)}
	stopped.receive(stopped.transfer("1", 25_000, ordered.Code))
	if n, err := stopped.Reconcile(t.Context(), stopped.clock); err != nil || n != 1 || stopped.paid(buyer) != 110 {
		t.Fatalf("Reconcile = %d, %v; %+v", n, err, stopped.store.accounts[buyer])
	}

	// The month's AI budget is used up: sales come back with it.
	id := b.person(0, 0)
	waiting := b.buy(id, "small")
	b.store.months[domain.MonthOf(b.clock)] = domain.Spend{Total: 49_990_000}
	if s := shop(b); s.Selling || s.ResumesAt == nil || !s.ResumesAt.Equal(nextMonth) {
		t.Fatalf("budget reached: %+v", s)
	}
	e := b.noOrder(id, "small", "SALES_CLOSED", errs.KindUnavailable)
	if at, _ := e.Meta["resumesAt"].(time.Time); !at.Equal(nextMonth) {
		t.Fatalf("meta = %v", e.Meta)
	}
	// Money that is on its way still counts.
	b.receive(b.transfer("1", 25_000, waiting.Code))
	if o := b.order(id, waiting.ID); o.State != domain.OrderPaid {
		t.Fatalf("order = %+v", o)
	}
}
