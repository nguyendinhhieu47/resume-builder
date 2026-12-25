package app

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

var nextMonth = time.Date(2026, 12, 31, 17, 0, 0, 0, time.UTC)

func TestWhoMayUse(t *testing.T) {
	b := newBench(t)
	guest := uuid.New()
	if e := b.refused(guest, "REGISTRATION_REQUIRED"); e.Kind != errs.KindForbidden {
		t.Errorf("guest: kind %v", e.Kind)
	}
	unconfirmed := uuid.New()
	b.people[unconfirmed] = domain.AccountStatus{Registered: true, Email: "an@example.com"}
	if e := b.refused(unconfirmed, "EMAIL_NOT_VERIFIED"); e.Kind != errs.KindForbidden {
		t.Errorf("unconfirmed: kind %v", e.Kind)
	}
	if e := b.refused(b.person(0, 0), "CREDITS_EXHAUSTED"); e.Kind != errs.KindPaymentRequired {
		t.Errorf("no credits: kind %v", e.Kind)
	}

	confirmed := b.person(0, 1)
	if o := b.overview(confirmed); !o.Available || o.Reason != "" || o.Next != domain.KindPaid || o.Paid != 1 {
		t.Fatalf("overview = %+v", o)
	}
	b.hold(confirmed)
	_ = b.refused(confirmed, "CREDITS_EXHAUSTED")

	off := newBench(t, func(s *Settings) { s.Configured = false })
	if e := off.refused(off.person(3, 3), "AI_NOT_CONFIGURED"); e.Kind != errs.KindUnavailable {
		t.Errorf("not configured: kind %v", e.Kind)
	}
}

func TestHold_FreeBeforePaid(t *testing.T) {
	b := newBench(t)
	id := b.person(1, 1)
	if o := b.overview(id); o.Next != domain.KindFree {
		t.Fatalf("next = %q", o.Next)
	}
	first := b.hold(id)
	if o := b.overview(id); o.Free != 0 || o.Paid != 1 || o.Next != domain.KindPaid {
		t.Fatalf("after the first: %+v", o)
	}
	second := b.hold(id)
	if o := b.overview(id); o.Free != 0 || o.Paid != 0 {
		t.Fatalf("after the second: %+v", o)
	}
	if got := b.month(); got != (domain.Spend{Trial: 20_000, Total: 40_000}) {
		t.Fatalf("reserved = %+v", got)
	}
	r := b.store.requests[first]
	if r.Kind != domain.KindFree || r.Feature != domain.FeatureChat || r.Model != "test-model" || r.State != domain.StateHeld {
		t.Fatalf("request = %+v", r)
	}

	// Each credit goes back where it came from, and the month keeps the real cost.
	b.settle(first, false, 0)
	b.settle(second, false, 1_500)
	if o := b.overview(id); o.Free != 1 || o.Paid != 1 {
		t.Fatalf("after both returned: %+v", o)
	}
	if got := b.month(); got != (domain.Spend{Trial: 0, Total: 1_500}) {
		t.Fatalf("month = %+v", got)
	}
}

func TestTrialBudgetReached(t *testing.T) {
	b := newBench(t)
	b.store.months[domain.MonthOf(b.clock)] = domain.Spend{Trial: 4_990_000, Total: 4_990_000}
	both := b.person(2, 1)
	if o := b.overview(both); !o.Available || o.Next != domain.KindPaid || !o.TrialExhausted || o.ResumesAt != nil {
		t.Fatalf("overview = %+v", o)
	}
	b.hold(both)
	if o := b.store.accounts[both].Balance; o != (domain.Balance{Free: 2}) {
		t.Fatalf("balance = %+v, want the paid credit used", o)
	}

	// Only free ones left: they work again next month.
	e := b.refused(both, "CREDITS_EXHAUSTED")
	if at, _ := e.Meta["resumesAt"].(time.Time); !at.Equal(nextMonth) {
		t.Fatalf("meta = %v", e.Meta)
	}
	if o := b.overview(both); !o.TrialExhausted || o.Free != 2 || o.ResumesAt == nil || !o.ResumesAt.Equal(nextMonth) {
		t.Fatalf("overview = %+v", o)
	}
	if o := b.overview(b.person(0, 1)); o.TrialExhausted {
		t.Fatalf("no free credits to be stopped: %+v", o)
	}
	b.clock = nextMonth
	if o := b.overview(both); !o.Available || o.Next != domain.KindFree || o.TrialExhausted {
		t.Fatalf("next month = %+v", o)
	}
}

func TestTotalBudgetReached(t *testing.T) {
	b := newBench(t)
	b.store.months[domain.MonthOf(b.clock)] = domain.Spend{Total: 49_990_000}
	id := b.person(1, 1)
	e := b.refused(id, "AI_BUDGET_REACHED")
	if at, _ := e.Meta["resumesAt"].(time.Time); e.Kind != errs.KindUnavailable || !at.Equal(nextMonth) {
		t.Fatalf("error = %+v", e)
	}
	if o := b.overview(id); o.Free != 1 || o.Paid != 1 || o.ResumesAt == nil || !o.ResumesAt.Equal(nextMonth) {
		t.Fatalf("overview = %+v", o)
	}
	b.clock = nextMonth
	b.hold(id)
}

func TestUnlimited(t *testing.T) {
	b := newBench(t, func(s *Settings) { s.Unlimited = true })
	guest := uuid.New()
	if o := b.overview(guest); !o.Available || !o.Unlimited || o.Next != "" || o.Reason != "" {
		t.Fatalf("guest = %+v", o)
	}
	id := b.person(1, 1)
	entries := len(b.store.entries)
	for i, who := range []uuid.UUID{guest, id} {
		b.settle(b.hold(who), i == 0, 700)
	}
	b.hold(guest)
	if len(b.store.entries) != entries || b.store.accounts[id].Balance != (domain.Balance{Free: 1, Paid: 1}) {
		t.Fatal("unlimited use touched a balance")
	}
	if _, ok := b.store.accounts[guest]; ok {
		t.Fatal("a guest got a credit account")
	}
	if got := b.month(); got != (domain.Spend{Total: 21_400}) {
		t.Fatalf("month = %+v", got)
	}
	// Nothing was returned, so nothing is paused.
	for range domain.MaxReturnsPerDay + 1 {
		b.settle(b.hold(id), false, 0)
	}

	b.store.months[domain.MonthOf(b.clock)] = domain.Spend{Total: 49_990_000}
	_ = b.refused(guest, "AI_BUDGET_REACHED")

	off := newBench(t, func(s *Settings) { s.Unlimited, s.Configured = true, false })
	_ = off.refused(uuid.New(), "AI_NOT_CONFIGURED")
}

// Guests and people without a confirmed address get another reason first, and
// must still not be invited to an AI that is not there.
func TestConfigured_ToldWhateverTheReason(t *testing.T) {
	on, off := newBench(t), newBench(t, func(s *Settings) { s.Configured = false })
	guest := uuid.New()
	if o := on.overview(guest); !o.Configured || o.Reason != "REGISTRATION_REQUIRED" {
		t.Errorf("with an AI key = %+v", o)
	}
	if o := off.overview(guest); o.Configured || o.Reason != "REGISTRATION_REQUIRED" {
		t.Errorf("without an AI key = %+v", o)
	}
}

func TestPausedAfterTenReturnsInADay(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 20)
	for i := range 9 {
		b.settle(b.hold(id), false, 100)
		if o := b.overview(id); !o.Available {
			t.Fatalf("paused after %d returns", i+1)
		}
	}
	b.settle(b.hold(id), true, 100) // a delivered one does not count
	b.settle(b.hold(id), false, 100)

	midnight := time.Date(2026, 12, 25, 17, 0, 0, 0, time.UTC)
	e := b.refused(id, "AI_PAUSED_TODAY")
	if at, _ := e.Meta["resumesAt"].(time.Time); e.Kind != errs.KindTooManyRequests || !at.Equal(midnight) {
		t.Fatalf("error = %+v", e)
	}
	if o := b.overview(id); o.Paid != 19 || o.ResumesAt == nil || !o.ResumesAt.Equal(midnight) {
		t.Fatalf("overview = %+v", o)
	}
	b.hold(b.person(0, 1)) // nobody else is paused

	b.clock = midnight.Add(-time.Second)
	_ = b.refused(id, "AI_PAUSED_TODAY")
	b.clock = midnight
	b.hold(id)
}

// An outage of the AI service returns credits too, and costs the owner nothing.
func TestNotPausedByReturnsThatCostNothing(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 5)
	for range domain.MaxReturnsPerDay + 5 {
		b.settle(b.hold(id), false, 0)
	}
	if o := b.overview(id); !o.Available || o.Paid != 5 {
		t.Fatalf("overview = %+v", o)
	}
	// Nobody knows what a lost one cost, so it counts.
	for range domain.MaxReturnsPerDay {
		b.settle(b.hold(id), false, domain.ReserveMicros)
	}
	_ = b.refused(id, "AI_PAUSED_TODAY")
}

// Requests that still run may all come back, so they count with the returned ones.
func TestPausedWithTenRunning(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 20)
	var running []uuid.UUID
	for range domain.MaxReturnsPerDay {
		running = append(running, b.hold(id))
	}
	_ = b.refused(id, "AI_PAUSED_TODAY")
	b.settle(running[0], false, 100) // returned instead of running: still ten
	_ = b.refused(id, "AI_PAUSED_TODAY")
	b.settle(running[1], true, 0)
	b.hold(id)
}

// A negative cost would make the budget larger with every request.
func TestSettle_NegativeCostKeepsTheReservation(t *testing.T) {
	b := newBench(t)
	req := b.hold(b.person(1, 0))
	b.settle(req, true, -1)
	if got := b.month(); got != (domain.Spend{Trial: 20_000, Total: 20_000}) {
		t.Fatalf("month = %+v", got)
	}
	if got := b.store.requests[req].Usage; got != (domain.Usage{InputTokens: 10, OutputTokens: 5, CostMicros: 20_000}) {
		t.Fatalf("usage = %+v", got)
	}
}

func TestSettle_OnceAndWithTheGivenCost(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 2)
	spent := b.hold(id)
	b.settle(spent, true, 900)
	b.settle(spent, false, 0)
	if o := b.overview(id); o.Paid != 1 {
		t.Fatalf("a settled request was returned: %+v", o)
	}
	if got := b.month(); got != (domain.Spend{Total: 900}) {
		t.Fatalf("month = %+v", got)
	}
	r := b.store.requests[spent]
	if r.State != domain.StateSpent || r.Usage != (domain.Usage{InputTokens: 10, OutputTokens: 5, CostMicros: 900}) || r.SettledAt == nil {
		t.Fatalf("request = %+v", r)
	}

	returned := b.hold(id)
	b.settle(returned, false, 0)
	b.settle(returned, false, 0)
	if o := b.overview(id); o.Paid != 1 {
		t.Fatalf("returned twice: %+v", o)
	}
	if got := b.month(); got != (domain.Spend{Total: 900}) {
		t.Fatalf("a cost of zero must free the whole reservation: %+v", got)
	}
	if err := b.Settle(t.Context(), uuid.New(), true, domain.Usage{}); !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("unknown request: %v", err)
	}
}

// The person closes the tab: the request's context ends before it is settled.
func TestSettle_AfterTheCallerIsGone(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 1)
	req := b.hold(id)
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if err := b.Settle(ctx, req, false, domain.Usage{}); err != nil {
		t.Fatalf("Settle: %v", err)
	}
	if o := b.overview(id); o.Paid != 1 {
		t.Fatalf("overview = %+v", o)
	}
}

// The reservation belongs to the month it was made in.
func TestSettle_InTheMonthOfTheHold(t *testing.T) {
	b := newBench(t)
	b.clock = nextMonth.Add(-time.Minute)
	req := b.hold(b.person(1, 0))
	held := domain.MonthOf(b.clock)
	b.clock = nextMonth.Add(time.Minute)
	b.settle(req, true, 300)
	if got := b.store.months[held]; got != (domain.Spend{Trial: 300, Total: 300}) {
		t.Fatalf("month of the hold = %+v", got)
	}
	if got := b.month(); got != (domain.Spend{}) {
		t.Fatalf("new month = %+v", got)
	}
}

func TestSettle_AfterTheAccountIsDeleted(t *testing.T) {
	b := newBench(t)
	for _, cleared := range []bool{true, false} { // the user is gone before, or just after, the first read
		id := b.person(0, 1)
		req := b.hold(id)
		b.store.deleted[id] = true
		delete(b.store.accounts, id)
		if cleared {
			r := b.store.requests[req]
			r.UserID = nil
			b.store.requests[req] = r
		}
		entries := len(b.store.entries)
		b.settle(req, false, 0)
		if got := b.store.requests[req].State; got != domain.StateReturned || len(b.store.entries) != entries {
			t.Fatalf("state = %s, entries %d, want %d", got, len(b.store.entries), entries)
		}
	}
	if got := b.month(); got != (domain.Spend{}) {
		t.Fatalf("month = %+v", got)
	}
}

func TestStaleHolds(t *testing.T) {
	b := newBench(t)
	mine, other := b.person(1, 0), b.person(0, 1)
	req := b.hold(mine)
	b.hold(other)

	b.clock = b.clock.Add(15 * time.Minute)
	if o := b.overview(mine); o.Free != 0 {
		t.Fatalf("returned after exactly 15 minutes: %+v", o)
	}
	b.clock = b.clock.Add(time.Second)
	if o := b.overview(mine); o.Free != 1 || o.Next != domain.KindFree {
		t.Fatalf("overview = %+v", o)
	}
	if got := b.store.accounts[other].Balance.Paid; got != 0 {
		t.Fatal("somebody else's hold was returned")
	}
	// Nobody knows what it cost: the worst case stays counted.
	if got := b.month(); got != (domain.Spend{Trial: 20_000, Total: 40_000}) {
		t.Fatalf("month = %+v", got)
	}
	if r := b.store.requests[req]; r.State != domain.StateReturned || r.Usage.CostMicros != 20_000 {
		t.Fatalf("request = %+v", r)
	}
	for _, want := range []int64{1, 0} {
		if n, err := b.ReleaseStale(t.Context(), b.clock); err != nil || n != want {
			t.Fatalf("ReleaseStale = %d, %v, want %d", n, err, want)
		}
	}
	b.settle(req, true, 0) // too late: changes nothing
	if o := b.overview(mine); o.Free != 1 {
		t.Fatalf("overview = %+v", o)
	}
	if got := b.month(); got != (domain.Spend{Trial: 20_000, Total: 40_000}) {
		t.Fatalf("month = %+v", got)
	}
}

// Somebody else takes the last of a budget between the decision and the reservation.
func TestHold_BudgetTakenMeanwhile(t *testing.T) {
	b := newBench(t)
	month := domain.MonthOf(b.clock)
	id := b.person(1, 1)
	b.store.months[month] = domain.Spend{Trial: 4_980_000, Total: 4_980_000}
	taken := domain.Spend{Trial: 5_000_000, Total: 5_000_000}
	b.store.beforeReserve = func() { b.store.months[month] = taken }
	b.store.afterRollback = func() { b.store.months[month], b.store.beforeReserve = taken, nil }

	// The free credit was chosen first; the second try finds the trial budget reached.
	req := b.hold(id)
	if got := b.store.requests[req].Kind; got != domain.KindPaid || len(b.store.requests) != 1 {
		t.Fatalf("kind = %s, %d requests", got, len(b.store.requests))
	}
	if got := b.store.accounts[id].Balance; got != (domain.Balance{Free: 1}) {
		t.Fatalf("balance = %+v", got)
	}

	// It cannot go on for ever. Here the month has room again each time.
	b.store.months[month] = domain.Spend{}
	b.store.beforeReserve = func() { b.store.months[month] = domain.Spend{Total: 50_000_000} }
	b.store.afterRollback = nil
	_, err := b.Hold(t.Context(), b.person(0, 1), domain.FeatureChat)
	e, ok := errs.As(err)
	if !ok || e.Code != "AI_BUSY" || e.Kind != errs.KindUnavailable || e.Meta["resumesAt"] != nil {
		t.Fatalf("Hold = %v", err)
	}

	// Lost for the last time: the answer is the reason that holds now.
	tries := 0
	b.store.afterRollback = func() {
		if tries++; tries == holdAttempts {
			b.store.months[month] = taken
		}
	}
	_, err = b.Hold(t.Context(), b.person(1, 0), domain.FeatureChat)
	e, ok = errs.As(err)
	if !ok || e.Code != "CREDITS_EXHAUSTED" || e.Meta["resumesAt"] != nextMonth {
		t.Fatalf("Hold = %v", err)
	}
}
