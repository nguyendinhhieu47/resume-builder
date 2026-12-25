package app

import (
	"bytes"
	"context"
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

func (m *memBooks) Hold(_ context.Context, id uuid.UUID) (domain.HeldTransfer, error) {
	for _, t := range m.transfers {
		if t.ID == id {
			state := t.State()
			if closed := m.closed[id]; closed != "" {
				state = closed
			}
			return domain.HeldTransfer{State: state, AmountVND: t.AmountVND, Credits: t.Credits, OrderID: t.OrderID}, m.mustBeInTx()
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

// refusedAs expects a refusal of this kind that changed nothing.
func (b *adminBench) refusedAs(err error, kind errs.Kind, before memState, text string) {
	b.t.Helper()
	e, ok := errs.As(err)
	if !ok || e.Kind != kind || !strings.Contains(e.Message, text) {
		b.t.Fatalf("err = %v, want a refusal about %q", err, text)
	}
	if len(b.store.entries) != len(before.entries) {
		b.t.Fatal("a refusal changed the history")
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
		"large without yes":   {Grant{Email: b.email(id), Credits: 1001, Note: "n"}, errs.KindValidation, "--yes"},
		"beyond any grant":    {Grant{Email: b.email(id), Credits: 1_000_001, Note: "n", Yes: true}, errs.KindValidation, "1000000"},
		"unknown transaction": {Grant{Email: b.email(id), Credits: 1, Note: "n", TransactionID: &unknown}, errs.KindNotFound, "no transfer"},
	} {
		before := b.store.clone()
		_, err := b.admin.Grant(t.Context(), tc.grant)
		t.Log(name)
		b.refusedAs(err, tc.kind, before, tc.text)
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
	b.refusedAs(err, errs.KindConflict, before, "--yes")
	g.Yes = true
	if _, err := b.admin.Grant(t.Context(), g); err != nil || b.paid(id) != 2000 {
		t.Fatalf("with yes: %v, %d", err, b.paid(id))
	}
	g.Yes = false
	b.clock = b.clock.Add(11 * time.Minute)
	if _, err := b.admin.Grant(t.Context(), g); err != nil || b.paid(id) != 3000 {
		t.Fatalf("later: %v, %d", err, b.paid(id))
	}
	large := Grant{Email: b.email(id), Credits: 1001, Note: "n", Yes: true}
	if _, err := b.admin.Grant(t.Context(), large); err != nil || b.paid(id) != 4001 {
		t.Fatalf("large: %v, %d", err, b.paid(id))
	}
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
	if err != nil || got != (Refunded{AmountVND: 25_000, Granted: 30, Taken: 25}) || b.paid(id) != 0 {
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
	if _, err := b.admin.Grant(t.Context(), Grant{Email: b.email(friend), Credits: 40, Note: "n", TransactionID: &row, Yes: true}); err != nil {
		t.Fatal(err)
	}
	// Settled by the grant: nothing more to do with it.
	before := b.store.clone()
	_, err := b.admin.Refund(t.Context(), row, "n")
	b.refusedAs(err, errs.KindConflict, before, "settled already")

	_, plain := b.transferFor(buyer, 25_000)
	got, err := b.admin.Refund(t.Context(), plain, "n")
	if err != nil || got.Taken != 30 || got.Granted != 30 || b.paid(buyer) != 130 || b.paid(friend) != 43 {
		t.Fatalf("Refund = %+v, %v; %d and %d", got, err, b.paid(buyer), b.paid(friend))
	}
}

func TestAdminRefund_NothingToTake(t *testing.T) {
	b := newAdminBench(t)
	id := b.person(0, 4)
	_, short := b.transferFor(id, 10_000)
	got, err := b.admin.Refund(t.Context(), short, "sent back")
	if err != nil || got != (Refunded{AmountVND: 10_000}) || b.paid(id) != 4 || b.books.closed[short] != domain.TransactionRefunded || b.books.notes[short] != "sent back" {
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
	before := b.store.clone()
	_, err := b.admin.Refund(t.Context(), row, " ")
	b.refusedAs(err, errs.KindValidation, before, "note")
	_, err = b.admin.Refund(t.Context(), uuid.New(), "n")
	b.refusedAs(err, errs.KindNotFound, before, "no transfer")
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
		_, err := b.admin.Report(t.Context(), month)
		b.refusedAs(err, errs.KindValidation, b.store.clone(), "YYYY-MM")
	}
}
