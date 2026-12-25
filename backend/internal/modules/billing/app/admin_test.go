package app

import (
	"bytes"
	"context"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// memBooks is the owner's view of a memStore.
type memBooks struct {
	*memStore
	notes map[uuid.UUID]string
	// month and the bounds that were asked for, and what to answer.
	month, from, to time.Time
	report          domain.MonthReport
}

var _ domain.AdminRepository = (*memBooks)(nil)

func (m *memBooks) Unmatched(context.Context) ([]domain.Unmatched, error) {
	var out []domain.Unmatched
	for _, t := range m.transfers {
		if t.State() != domain.TransactionAttention || m.closed[t.ID] != "" {
			continue
		}
		u := domain.Unmatched{ID: t.ID, OccurredAt: t.OccurredAt, AmountVND: t.AmountVND, Reason: t.Reason, Credits: t.Credits, Content: t.Content}
		if t.OrderID != nil {
			u.OrderCode, u.UserID = m.orders[*t.OrderID].Code, m.orders[*t.OrderID].UserID
		}
		out = append(out, u)
	}
	return out, nil
}

func (m *memBooks) Find(_ context.Context, codes []string, userID *uuid.UUID) ([]domain.FoundTransfer, error) {
	var out []domain.FoundTransfer
	for _, t := range m.transfers {
		var order domain.Order
		if t.OrderID != nil {
			order = m.orders[*t.OrderID]
		}
		hit := slices.Contains(codes, order.Code) || (userID != nil && (order.UserID != nil && *order.UserID == *userID ||
			slices.ContainsFunc(m.entries, func(e domain.Entry) bool {
				return e.UserID == *userID && e.TransactionID != nil && *e.TransactionID == t.ID
			})))
		if !hit {
			continue
		}
		state := t.State()
		if closed := m.closed[t.ID]; closed != "" {
			state = closed
		}
		out = append(out, domain.FoundTransfer{ID: t.ID, OccurredAt: t.OccurredAt, AmountVND: t.AmountVND, State: state, Credits: t.Credits, OrderCode: order.Code})
	}
	return out, nil
}

func (m *memBooks) Hold(_ context.Context, id uuid.UUID) (domain.HeldTransfer, error) {
	for _, t := range m.transfers {
		if t.ID == id {
			state := t.State()
			if closed := m.closed[id]; closed != "" {
				state = closed
			}
			held := domain.HeldTransfer{State: state, Reason: t.Reason, Note: m.notes[id], AmountVND: t.AmountVND, Credits: t.Credits, OccurredAt: t.OccurredAt, OrderID: t.OrderID}
			if t.OrderID != nil {
				held.OrderCode, held.BuyerID = m.orders[*t.OrderID].Code, m.orders[*t.OrderID].UserID
			}
			return held, m.mustBeInTx()
		}
	}
	return domain.HeldTransfer{}, errs.NotFound("TRANSFER_NOT_FOUND", "There is no transfer with this id")
}

func (m *memBooks) Close(_ context.Context, id uuid.UUID, state domain.TransactionState, add int, note string) error {
	i := slices.IndexFunc(m.transfers, func(t memTransfer) bool { return t.ID == id })
	m.transfers[i].Credits += add
	m.closed[id], m.notes[id] = state, note
	return m.mustBeInTx()
}

func (m *memBooks) Recipients(_ context.Context, id uuid.UUID) ([]domain.Recipient, error) {
	var out []domain.Recipient
	for _, e := range m.entries {
		if e.TransactionID == nil || *e.TransactionID != id || e.Delta < 0 || m.deleted[e.UserID] {
			continue
		}
		if i := slices.IndexFunc(out, func(r domain.Recipient) bool { return r.UserID == e.UserID }); i >= 0 {
			out[i].Credits += e.Delta
		} else {
			out = append(out, domain.Recipient{UserID: e.UserID, Credits: e.Delta})
		}
	}
	slices.SortFunc(out, func(a, b domain.Recipient) int { return bytes.Compare(a.UserID[:], b.UserID[:]) })
	return out, nil
}

func (m *memBooks) Given(_ context.Context, userID uuid.UUID, credits int, note string, since time.Time) (bool, error) {
	return slices.ContainsFunc(m.entries, func(e domain.Entry) bool {
		return e.UserID == userID && e.Reason == domain.ReasonGrant && e.TransactionID == nil && e.Delta == credits && e.Note == note && !e.At.Before(since)
	}), m.mustBeInTx()
}

func (m *memBooks) Report(_ context.Context, month, from, to time.Time) (domain.MonthReport, error) {
	m.month, m.from, m.to = month, from, to
	return m.report, nil
}

type memFinder struct{ people memAccounts }

func (f memFinder) ByEmail(_ context.Context, email string) (uuid.UUID, bool, error) {
	for id, a := range f.people {
		if a.Registered && a.Email == email {
			return id, true, nil
		}
	}
	return uuid.Nil, false, nil
}

type adminBench struct {
	*bench
	admin *Admin
	books *memBooks
}

func newAdminBench(t *testing.T) *adminBench {
	b := newBench(t)
	books := &memBooks{memStore: b.store, notes: map[uuid.UUID]string{}}
	admin := NewAdmin(AdminDeps{UoW: b.store, Accounts: b.people, Finder: memFinder{b.people}, Credits: b.store, Orders: memOrders{b.store}, Books: books})
	admin.now = func() time.Time { return b.clock }
	return &adminBench{bench: b, admin: admin, books: books}
}

func (b *adminBench) email(id uuid.UUID) string { return b.people[id].Email }

// transferFor stores a transfer of an order of a person.
func (b *adminBench) transferFor(id uuid.UUID, amount int64) (order OrderView, row uuid.UUID) {
	b.t.Helper()
	order = b.buy(id, "small")
	b.receive(b.transfer("7"+order.Code, amount, order.Code))
	return order, b.store.transfers[len(b.store.transfers)-1].ID
}

// on reports failures to a subtest.
func (b *adminBench) on(t *testing.T) { b.t = t }

// refusedAs expects a refusal of this kind that changed nothing.
func (b *adminBench) refusedAs(err error, kind errs.Kind, before memState, text string) {
	b.t.Helper()
	e, ok := errs.As(err)
	if !ok || e.Kind != kind || !strings.Contains(e.Message, text) {
		b.t.Fatalf("err = %v, want a refusal about %q", err, text)
	}
	now := b.store.memState
	for what, pair := range map[string][2]any{
		"transfers": {before.transfers, now.transfers}, "closed transfers": {before.closed, now.closed},
		"orders": {before.orders, now.orders}, "balances": {before.accounts, now.accounts}, "history": {before.entries, now.entries},
	} {
		if !reflect.DeepEqual(pair[0], pair[1]) {
			b.t.Fatalf("a refusal changed the %s", what)
		}
	}
}

func TestAdminGrant_Refused(t *testing.T) {
	b := newAdminBench(t)
	id := b.person(0, 0)
	guest := uuid.New()
	b.people[guest] = domain.AccountStatus{Email: "guest@example.com"}
	unknown := uuid.New()
	for name, tc := range map[string]struct {
		grant Grant
		kind  errs.Kind
		text  string
	}{
		"unknown address":     {Grant{Email: "nobody@example.com", Credits: 1, Note: "n"}, errs.KindNotFound, "no registered account"},
		"not registered":      {Grant{Email: "guest@example.com", Credits: 1, Note: "n"}, errs.KindNotFound, "no registered account"},
		"no address":          {Grant{Email: " ", Credits: 1, Note: "n"}, errs.KindValidation, "email"},
		"zero":                {Grant{Email: b.email(id), Credits: 0, Note: "n"}, errs.KindValidation, "1 or more"},
		"negative":            {Grant{Email: b.email(id), Credits: -5, Note: "n"}, errs.KindValidation, "1 or more"},
		"no note":             {Grant{Email: b.email(id), Credits: 1, Note: "  "}, errs.KindValidation, "note"},
		"a note with NUL":     {Grant{Email: b.email(id), Credits: 1, Note: "a\x00"}, errs.KindValidation, "note"},
		"a huge note":         {Grant{Email: b.email(id), Credits: 1, Note: strings.Repeat("x", 501)}, errs.KindValidation, "note"},
		"large without yes":   {Grant{Email: b.email(id), Credits: 1001, Note: "n"}, errs.KindConflict, "--yes"},
		"beyond any grant":    {Grant{Email: b.email(id), Credits: 1_000_001, Note: "n", Yes: true}, errs.KindValidation, "1000000"},
		"unknown transaction": {Grant{Email: b.email(id), Credits: 1, Note: "n", TransactionID: &unknown}, errs.KindNotFound, "no transfer"},
	} {
		t.Run(name, func(t *testing.T) {
			b.on(t)
			before := b.store.clone()
			_, err := b.admin.Grant(t.Context(), tc.grant)
			b.refusedAs(err, tc.kind, before, tc.text)
		})
	}
}

func TestAdminGrant_Gift(t *testing.T) {
	b := newAdminBench(t)
	id := b.person(0, 0)
	g := Grant{Email: " " + strings.ToUpper(b.email(id)) + " ", Credits: 1000, Note: " for the bug report "}
	got, err := b.admin.Grant(t.Context(), g)
	if err != nil || got != (Granted{Balance: 1000}) || b.paid(id) != 1000 {
		t.Fatalf("Grant = %+v, %v", got, err)
	}
	e := b.store.entries[len(b.store.entries)-1]
	if e.Kind != domain.KindPaid || e.Reason != domain.ReasonGrant || e.Delta != 1000 || e.Note != "for the bug report" || e.TransactionID != nil {
		t.Fatalf("entry = %+v", e)
	}
	// The same again is taken for the same command run twice.
	before := b.store.clone()
	_, err = b.admin.Grant(t.Context(), g)
	b.refusedAs(err, errs.KindConflict, before, "--again")
	g.Yes = true
	before = b.store.clone()
	_, err = b.admin.Grant(t.Context(), g)
	b.refusedAs(err, errs.KindConflict, before, "--again")
	g.Yes, g.Again = false, true
	if _, err := b.admin.Grant(t.Context(), g); err != nil || b.paid(id) != 2000 {
		t.Fatalf("again: %v, %d", err, b.paid(id))
	}
	g.Again = false
	b.clock = b.clock.Add(11 * time.Minute)
	if _, err := b.admin.Grant(t.Context(), g); err != nil || b.paid(id) != 3000 {
		t.Fatalf("later: %v, %d", err, b.paid(id))
	}
	large := Grant{Email: b.email(id), Credits: 1001, Note: "n", Yes: true}
	if _, err := b.admin.Grant(t.Context(), large); err != nil || b.paid(id) != 4001 {
		t.Fatalf("large: %v, %d", err, b.paid(id))
	}
	before = b.store.clone()
	_, err = b.admin.Grant(t.Context(), large)
	b.refusedAs(err, errs.KindConflict, before, "--again")
	// All reasons at once.
	large.Yes = false
	_, err = b.admin.Grant(t.Context(), large)
	b.refusedAs(err, errs.KindConflict, before, "--yes")
	b.refusedAs(err, errs.KindConflict, before, "--again")
}

func TestAdminGrant_SettlesOnce(t *testing.T) {
	b := newAdminBench(t)
	id := b.person(0, 0)
	o, row := b.transferFor(id, 10_000)
	g := Grant{Email: b.email(id), Credits: 12, Note: "paid too little", TransactionID: &row}
	got, err := b.admin.Grant(t.Context(), g)
	if err != nil || got != (Granted{Balance: 12}) {
		t.Fatalf("Grant = %+v, %v", got, err)
	}
	if b.books.closed[row] != domain.TransactionSettled || b.books.notes[row] != "paid too little" {
		t.Fatalf("closed as %q %q", b.books.closed[row], b.books.notes[row])
	}
	e := b.store.entries[len(b.store.entries)-1]
	if e.TransactionID == nil || *e.TransactionID != row || e.OrderID != nil {
		t.Fatalf("entry = %+v", e)
	}
	if v := b.order(id, o.ID); v.State != domain.OrderPaid || b.store.orders[o.ID].PaidAt == nil {
		t.Fatalf("order = %+v", v)
	}
	for _, yes := range []bool{false, true} {
		g.Yes = yes
		before := b.store.clone()
		_, err := b.admin.Grant(t.Context(), g)
		b.refusedAs(err, errs.KindConflict, before, "settled already")
	}
}

func TestAdminGrant_CreditedAlready(t *testing.T) {
	b := newAdminBench(t)
	id := b.person(0, 0)
	_, row := b.transferFor(id, 25_000)
	g := Grant{Email: b.email(id), Credits: 5, Note: "sorry", TransactionID: &row}
	before := b.store.clone()
	_, err := b.admin.Grant(t.Context(), g)
	b.refusedAs(err, errs.KindConflict, before, "gave 30 credits already")
	g.Yes = true
	if got, err := b.admin.Grant(t.Context(), g); err != nil || got != (Granted{Before: 30, Balance: 35}) {
		t.Fatalf("Grant = %+v, %v", got, err)
	}
}

func TestAdminGrant_AccountDeletedMeanwhile(t *testing.T) {
	b := newAdminBench(t)
	id := b.person(0, 0)
	_, row := b.transferFor(id, 10_000)
	b.store.deleted[id] = true
	before := b.store.clone()
	_, err := b.admin.Grant(t.Context(), Grant{Email: b.email(id), Credits: 1, Note: "n", TransactionID: &row})
	b.refusedAs(err, errs.KindNotFound, before, "no registered account")
	if b.books.closed[row] != "" {
		t.Fatal("closed")
	}
}

func TestAdminRefund(t *testing.T) {
	b := newAdminBench(t)
	id := b.person(0, 7)
	o, row := b.transferFor(id, 25_000)
	for range 12 { // 7 older and 5 of these credits are used
		b.settle(b.hold(id), true, 1)
	}
	got, err := b.admin.Refund(t.Context(), row, "asked for it")
	want := Refunded{AmountVND: 25_000, Granted: 30, Taken: 25, OccurredAt: b.clock, OrderCode: o.Code, Email: b.email(id)}
	if err != nil || got != want || b.paid(id) != 0 {
		t.Fatalf("Refund = %+v, %v; %d left", got, err, b.paid(id))
	}
	e := b.store.entries[len(b.store.entries)-1]
	if e.Reason != domain.ReasonRefund || e.Delta != -25 || e.Kind != domain.KindPaid || e.Note != "asked for it" || *e.OrderID != o.ID || *e.TransactionID != row {
		t.Fatalf("entry = %+v", e)
	}
	before := b.store.clone()
	_, err = b.admin.Refund(t.Context(), row, "again")
	b.refusedAs(err, errs.KindConflict, before, "refunded already")
	_, err = b.admin.Grant(t.Context(), Grant{Email: b.email(id), Credits: 1, Note: "n", TransactionID: &row, Yes: true})
	b.refusedAs(err, errs.KindConflict, before, "refunded already")
}

// Only what this transfer gave is taken, also when more is there.
func TestAdminRefund_OnlyWhatTheTransferGave(t *testing.T) {
	b := newAdminBench(t)
	buyer, friend := b.person(0, 100), b.person(0, 3)
	_, row := b.transferFor(buyer, 60_000)
	if _, err := b.admin.Grant(t.Context(), Grant{Email: b.email(friend), Credits: 40, Note: "n", TransactionID: &row, Yes: true, OtherAccount: true}); err != nil {
		t.Fatal(err)
	}
	// Settled by the grant: both get taken back what this transfer gave them.
	got, err := b.admin.Refund(t.Context(), row, "n")
	if err != nil || got.Granted != 70 || got.Taken != 70 || b.paid(buyer) != 100 || b.paid(friend) != 3 {
		t.Fatalf("settled: %+v, %v; %d and %d", got, err, b.paid(buyer), b.paid(friend))
	}
	before := b.store.clone()
	_, err = b.admin.Refund(t.Context(), row, "n")
	b.refusedAs(err, errs.KindConflict, before, "refunded already")

	_, plain := b.transferFor(buyer, 25_000)
	got, err = b.admin.Refund(t.Context(), plain, "n")
	if err != nil || got.Taken != 30 || got.Granted != 30 || b.paid(buyer) != 100 || b.paid(friend) != 3 {
		t.Fatalf("Refund = %+v, %v; %d and %d", got, err, b.paid(buyer), b.paid(friend))
	}
}

// What the buyer's page needs: which money came back, and which credits went with it.
func TestAdminRefund_OnTheOrder(t *testing.T) {
	b := newAdminBench(t)
	id := b.person(0, 0)
	o, first := b.transferFor(id, 25_000)
	if v := b.order(id, o.ID); v.State != domain.OrderPaid || v.CreditsGranted != 30 || v.RefundedVND != 0 || v.CreditsRefunded != 0 {
		t.Fatalf("paid = %+v", v)
	}
	if _, err := b.admin.Refund(t.Context(), first, "n"); err != nil {
		t.Fatal(err)
	}
	if v := b.order(id, o.ID); v.State != domain.OrderPaid || v.ReceivedVND != 0 || v.CreditsGranted != 30 || v.RefundedVND != 25_000 || v.CreditsRefunded != 30 {
		t.Fatalf("refunded = %+v", v)
	}
	// Paid once more: these credits stay.
	b.receive(b.transfer("8"+o.Code, 25_000, o.Code))
	if v := b.order(id, o.ID); v.ReceivedVND != 25_000 || v.CreditsGranted != 60 || v.RefundedVND != 25_000 || v.CreditsRefunded != 30 {
		t.Fatalf("paid again = %+v", v)
	}
}

func TestAdminRefund_NothingToTake(t *testing.T) {
	b := newAdminBench(t)
	id := b.person(0, 4)
	_, short := b.transferFor(id, 10_000)
	got, err := b.admin.Refund(t.Context(), short, "sent back")
	if err != nil || got.AmountVND != 10_000 || got.Granted != 0 || got.Taken != 0 || b.paid(id) != 4 || b.books.closed[short] != domain.TransactionRefunded || b.books.notes[short] != "sent back" {
		t.Fatalf("short: %+v, %v, %d", got, err, b.paid(id))
	}
	_, row := b.transferFor(id, 25_000)
	b.store.deleted[id] = true
	got, err = b.admin.Refund(t.Context(), row, "account gone")
	if err != nil || got.Taken != 0 || got.Granted != 30 || b.books.closed[row] != domain.TransactionRefunded {
		t.Fatalf("deleted: %+v, %v", got, err)
	}
}

func TestAdminRefund_Refused(t *testing.T) {
	b := newAdminBench(t)
	id := b.person(0, 0)
	_, row := b.transferFor(id, 25_000)
	for name, tc := range map[string]struct {
		row  uuid.UUID
		note string
		kind errs.Kind
		text string
	}{
		"no note": {row, " ", errs.KindValidation, "note"},
		"unknown": {uuid.New(), "n", errs.KindNotFound, "no transfer"},
	} {
		t.Run(name, func(t *testing.T) {
			b.on(t)
			before := b.store.clone()
			_, err := b.admin.Refund(t.Context(), tc.row, tc.note)
			b.refusedAs(err, tc.kind, before, tc.text)
		})
	}
}

func TestAdminUnmatched(t *testing.T) {
	b := newAdminBench(t)
	id := b.person(0, 0)
	b.transferFor(id, 10_000)
	b.receive(b.transfer("8", 500, "who is this"))
	list, err := b.admin.Unmatched(t.Context())
	if err != nil || len(list) != 2 || list[0].Email != b.email(id) || list[1].Email != "" || list[1].Content != "who is this" {
		t.Fatalf("Unmatched = %+v, %v", list, err)
	}
}

func TestAdminReport(t *testing.T) {
	b := newAdminBench(t)
	// 00:30 on the first of January in Vietnam.
	b.clock = time.Date(2026, 12, 31, 17, 30, 0, 0, time.UTC)
	b.books.report = domain.MonthReport{UsedFree: 1, UsedPaid: 2, CostMicros: 12_000, CreditCostMicros: 10_000}
	got, err := b.admin.Report(t.Context(), "")
	if err != nil || got.AverageCostMicros != 3_333 || got.Month != time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC) {
		t.Fatalf("Report = %+v, %v", got, err)
	}
	b.books.report = domain.MonthReport{}
	if got, err = b.admin.Report(t.Context(), "2026-12"); err != nil || got.AverageCostMicros != 0 {
		t.Fatalf("Report = %+v, %v", got, err)
	}
	if b.books.month != time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC) ||
		!b.books.from.Equal(time.Date(2026, 11, 30, 17, 0, 0, 0, time.UTC)) || !b.books.to.Equal(time.Date(2026, 12, 31, 17, 0, 0, 0, time.UTC)) {
		t.Fatalf("asked for %v from %v to %v", b.books.month, b.books.from, b.books.to)
	}
	for _, month := range []string{"2026-13", "2026-1", "December", "2026-12-01"} {
		t.Run(month, func(t *testing.T) {
			b.on(t)
			before := b.store.clone()
			_, err := b.admin.Report(t.Context(), month)
			b.refusedAs(err, errs.KindValidation, before, "YYYY-MM")
		})
	}
}

func TestAdminGrant_OtherAccount(t *testing.T) {
	b := newAdminBench(t)
	buyer, friend := b.person(0, 0), b.person(0, 0)
	o, row := b.transferFor(buyer, 10_000)
	g := Grant{Email: b.email(friend), Credits: 12, Note: "n", TransactionID: &row}
	before := b.store.clone()
	_, err := b.admin.Grant(t.Context(), g)
	b.refusedAs(err, errs.KindConflict, before, b.email(buyer))
	b.refusedAs(err, errs.KindConflict, before, "--other-account")
	// --yes does not say this.
	g.Yes = true
	_, err = b.admin.Grant(t.Context(), g)
	b.refusedAs(err, errs.KindConflict, before, "--other-account")
	g.Yes, g.OtherAccount = false, true
	if _, err := b.admin.Grant(t.Context(), g); err != nil || b.paid(friend) != 12 || b.paid(buyer) != 0 {
		t.Fatalf("Grant: %v", err)
	}
	if v := b.order(buyer, o.ID); b.store.orders[o.ID].PaidAt != nil || v.State == domain.OrderPaid || v.CreditsGranted != 0 {
		t.Fatalf("the buyer's order says paid: %+v", v)
	}
}

func TestAdminDismiss(t *testing.T) {
	b := newAdminBench(t)
	id := b.person(0, 0)
	o, short := b.transferFor(id, 10_000)
	_, credited := b.transferFor(id, 25_000)
	for name, tc := range map[string]struct {
		row  uuid.UUID
		note string
		kind errs.Kind
		text string
	}{
		"no note":  {short, " ", errs.KindValidation, "note"},
		"unknown":  {uuid.New(), "n", errs.KindNotFound, "no transfer"},
		"credited": {credited, "n", errs.KindConflict, "credited already"},
	} {
		t.Run(name, func(t *testing.T) {
			b.on(t)
			before := b.store.clone()
			_, err := b.admin.Dismiss(t.Context(), tc.row, tc.note)
			b.refusedAs(err, tc.kind, before, tc.text)
		})
	}
	b.on(t)
	got, err := b.admin.Dismiss(t.Context(), short, "my own transfer")
	if err != nil || got.AmountVND != 10_000 || b.books.closed[short] != domain.TransactionDismissed || b.books.notes[short] != "my own transfer" {
		t.Fatalf("Dismiss = %+v, %v", got, err)
	}
	if v := b.order(id, o.ID); v.ReceivedVND != 0 {
		t.Fatalf("order = %+v", v)
	}
	before := b.store.clone()
	_, err = b.admin.Dismiss(t.Context(), short, "n")
	b.refusedAs(err, errs.KindConflict, before, "dismissed already")
	_, err = b.admin.Grant(t.Context(), Grant{Email: b.email(id), Credits: 1, Note: "n", TransactionID: &short})
	b.refusedAs(err, errs.KindConflict, before, "dismissed already")
	_, err = b.admin.Refund(t.Context(), short, "n")
	b.refusedAs(err, errs.KindConflict, before, "dismissed already")
}

// The surplus was sent back: the pack stays sold and the money received.
func TestAdminDismiss_Surplus(t *testing.T) {
	b := newAdminBench(t)
	id := b.person(0, 0)
	o, excess := b.transferFor(id, 60_000)
	order := b.order(id, o.ID)
	got, err := b.admin.Dismiss(t.Context(), excess, "sent 35,000 back")
	if err != nil || got.Credits != 30 || got.AmountVND != 60_000 || b.books.closed[excess] != domain.TransactionSettled || b.books.notes[excess] != "sent 35,000 back" {
		t.Fatalf("Dismiss = %+v, %v; %s", got, err, b.books.closed[excess])
	}
	if after := b.order(id, o.ID); !reflect.DeepEqual(after, order) || b.paid(id) != 30 {
		t.Fatalf("order = %+v, want %+v; %d credits", after, order, b.paid(id))
	}
	before := b.store.clone()
	_, err = b.admin.Dismiss(t.Context(), excess, "n")
	b.refusedAs(err, errs.KindConflict, before, "settled already")
	// All of it can still be paid back.
	r, err := b.admin.Refund(t.Context(), excess, "asked by mail")
	if err != nil || r.Taken != 30 || b.paid(id) != 0 || !r.SurplusClosed || r.EarlierNote != "sent 35,000 back" {
		t.Fatalf("Refund = %+v, %v", r, err)
	}
	if note := b.books.notes[excess]; note != "sent 35,000 back; refund: asked by mail" {
		t.Errorf("note = %q", note)
	}
}

func TestAdminFind(t *testing.T) {
	b := newAdminBench(t)
	id, other := b.person(0, 0), b.person(0, 0)
	o, row := b.transferFor(id, 25_000)
	b.transferFor(other, 25_000)
	code := strings.ToLower(o.Code[:4] + " " + o.Code[4:8] + " " + o.Code[8:])
	for name, find := range map[string][2]string{"by code": {code, ""}, "by address": {"", " " + strings.ToUpper(b.email(id))}} {
		list, err := b.admin.Find(t.Context(), find[0], find[1])
		if err != nil || len(list) != 1 || list[0].ID != row || list[0].State != domain.TransactionCredited || list[0].Credits != 30 || list[0].OrderCode != o.Code {
			t.Fatalf("%s: %+v, %v", name, list, err)
		}
	}
	for name, tc := range map[string]struct {
		order, email, text string
		kind               errs.Kind
	}{
		"neither":         {"", "", "one of", errs.KindValidation},
		"both":            {o.Code, b.email(id), "one of", errs.KindValidation},
		"no code":         {"hello", "", "order code", errs.KindValidation},
		"unknown address": {"", "nobody@example.com", "no registered account", errs.KindNotFound},
	} {
		t.Run(name, func(t *testing.T) {
			b.on(t)
			before := b.store.clone()
			_, err := b.admin.Find(t.Context(), tc.order, tc.email)
			b.refusedAs(err, tc.kind, before, tc.text)
		})
	}
}
