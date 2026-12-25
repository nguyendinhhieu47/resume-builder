package app

import (
	"context"
	"errors"
	"maps"
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// memState is everything a transaction can change.
type memState struct {
	accounts  map[uuid.UUID]domain.CreditAccount
	entries   []domain.Entry
	requests  map[uuid.UUID]domain.AIRequest
	months    map[time.Time]domain.Spend
	addresses map[string]bool
	grants    map[string]int
	alerted   map[time.Time]memAlert
	orders    map[uuid.UUID]domain.Order
	transfers []memTransfer
	// closed is what the owner's commands left a transfer as.
	closed map[uuid.UUID]domain.TransactionState
}

// memAlert is the budget mail that was sent for a month.
type memAlert struct {
	limit int64
	step  int
}

// memTransfer is a row of bank_transactions.
type memTransfer struct {
	domain.BankTransaction
	notifiedAt *time.Time
	other      domain.Transfer
}

func (s memState) clone() memState {
	return memState{
		accounts:  maps.Clone(s.accounts),
		entries:   slices.Clone(s.entries),
		requests:  maps.Clone(s.requests),
		months:    maps.Clone(s.months),
		addresses: maps.Clone(s.addresses),
		grants:    maps.Clone(s.grants),
		alerted:   maps.Clone(s.alerted),
		orders:    maps.Clone(s.orders),
		transfers: slices.Clone(s.transfers),
		closed:    maps.Clone(s.closed),
	}
}

// memStore is the database and the transactions of these tests: a failed
// transaction leaves nothing behind.
type memStore struct {
	memState
	deleted map[uuid.UUID]bool
	inTx    bool
	// beforeReserve runs just before the month is reserved, as another request would.
	beforeReserve func()
	afterRollback func()
	onCommit      func()
	// addTakes is how long storing a transfer takes, failAdd how it ends.
	addTakes time.Duration
	failAdd  error
}

var (
	_ domain.CreditRepository      = (*memStore)(nil)
	_ domain.RequestRepository     = (*memRequests)(nil)
	_ domain.BudgetRepository      = (*memBudget)(nil)
	_ domain.GrantCounter          = (*memStore)(nil)
	_ domain.OrderRepository       = (*memOrders)(nil)
	_ domain.TransactionRepository = (*memTransfers)(nil)
)

func newMemStore() *memStore {
	return &memStore{
		memState: memState{
			accounts:  map[uuid.UUID]domain.CreditAccount{},
			requests:  map[uuid.UUID]domain.AIRequest{},
			months:    map[time.Time]domain.Spend{},
			addresses: map[string]bool{},
			grants:    map[string]int{},
			alerted:   map[time.Time]memAlert{},
			orders:    map[uuid.UUID]domain.Order{},
			closed:    map[uuid.UUID]domain.TransactionState{},
		},
		deleted: map[uuid.UUID]bool{},
	}
}

func (m *memStore) WithinTransaction(ctx context.Context, fn func(context.Context) error) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	before := m.clone()
	m.inTx = true
	defer func() { m.inTx = false }()
	if err := fn(ctx); err != nil {
		m.memState = before
		if m.afterRollback != nil {
			m.afterRollback()
		}
		return err
	}
	if m.onCommit != nil {
		m.onCommit()
	}
	return nil
}

func (m *memStore) WithinUserTransaction(context.Context, uuid.UUID, func(context.Context) error) error {
	return errors.New("billing's tables are not granted to the user scope")
}

func (m *memStore) mustBeInTx() error {
	if !m.inTx {
		return errors.New("write outside a transaction")
	}
	return nil
}

func (m *memStore) Account(_ context.Context, id uuid.UUID) (domain.CreditAccount, error) {
	return m.accounts[id], nil
}

func (m *memStore) LockAccount(_ context.Context, id uuid.UUID) (domain.CreditAccount, error) {
	if err := m.mustBeInTx(); err != nil {
		return domain.CreditAccount{}, err
	}
	if m.deleted[id] {
		return domain.CreditAccount{}, errs.NotFound("ACCOUNT_NOT_FOUND", "gone")
	}
	a := m.accounts[id]
	a.UserID = id
	m.accounts[id] = a
	return a, nil
}

func (m *memStore) AddEntry(_ context.Context, e domain.Entry) error {
	if err := m.mustBeInTx(); err != nil {
		return err
	}
	a := m.accounts[e.UserID]
	switch e.Kind {
	case domain.KindFree:
		a.Balance.Free += e.Delta
	case domain.KindPaid:
		a.Balance.Paid += e.Delta
	default:
		return errors.New("no balance of kind " + string(e.Kind))
	}
	if a.Balance.Free < 0 || a.Balance.Paid < 0 {
		return errors.New("negative balance")
	}
	m.accounts[e.UserID] = a
	m.entries = append(m.entries, e)
	return nil
}

func (m *memStore) DecideTrial(_ context.Context, id uuid.UUID, at time.Time) error {
	a := m.accounts[id]
	a.TrialDecidedAt = &at
	m.accounts[id] = a
	return m.mustBeInTx()
}

func (m *memStore) HadTrial(_ context.Context, id uuid.UUID) (bool, error) {
	return slices.ContainsFunc(m.entries, func(e domain.Entry) bool { return e.UserID == id && e.Reason == domain.ReasonTrial }), nil
}

func (m *memStore) ClaimTrialAddress(_ context.Context, hash string, _ time.Time) (bool, error) {
	if m.addresses[hash] {
		return false, nil
	}
	m.addresses[hash] = true
	return true, m.mustBeInTx()
}

func (m *memStore) History(_ context.Context, id uuid.UUID, before int64, limit int) ([]domain.HistoryItem, error) {
	out := []domain.HistoryItem{}
	for i := len(m.entries) - 1; i >= 0 && len(out) < limit; i-- {
		e, n := m.entries[i], int64(i+1)
		if e.UserID != id || e.Reason == domain.ReasonReturn || (before > 0 && n >= before) {
			continue
		}
		item := domain.HistoryItem{ID: n, Kind: e.Kind, Delta: e.Delta, Reason: e.Reason, At: e.At}
		if e.RequestID != nil {
			r := m.requests[*e.RequestID]
			item.Feature, item.Returned = r.Feature, r.State == domain.StateReturned
		}
		out = append(out, item)
	}
	return out, nil
}

func (m *memStore) Add(_ context.Context, ip string, at time.Time) (int, error) {
	key := ip + domain.StartOfDay(at).String()
	m.grants[key]++
	return m.grants[key], m.mustBeInTx()
}

type memRequests struct{ *memStore }

func (m memRequests) Create(_ context.Context, r domain.AIRequest) error {
	m.requests[r.ID] = r
	return m.mustBeInTx()
}

func (m memRequests) Get(_ context.Context, id uuid.UUID) (domain.AIRequest, error) {
	r, ok := m.requests[id]
	if !ok {
		return r, errs.NotFound("AI_REQUEST_NOT_FOUND", "none")
	}
	return r, nil
}

func (m memRequests) Lock(ctx context.Context, id uuid.UUID) (domain.AIRequest, error) {
	if err := m.mustBeInTx(); err != nil {
		return domain.AIRequest{}, err
	}
	return m.Get(ctx, id)
}

func (m memRequests) Finish(_ context.Context, id uuid.UUID, state domain.RequestState, u domain.Usage, at time.Time) error {
	r := m.requests[id]
	r.State, r.Usage, r.SettledAt = state, u, &at
	m.requests[id] = r
	return m.mustBeInTx()
}

func (m memRequests) CountReturnedOrHeld(_ context.Context, userID uuid.UUID, since time.Time) (int, error) {
	n := 0
	for _, r := range m.requests {
		if r.UserID == nil || *r.UserID != userID || r.Kind == domain.KindUnlimited {
			continue
		}
		if r.State == domain.StateHeld || (r.State == domain.StateReturned && r.Usage.CostMicros > 0 && !r.SettledAt.Before(since)) {
			n++
		}
	}
	return n, nil
}

func (m memRequests) Stale(_ context.Context, userID *uuid.UUID, before time.Time, limit int) ([]uuid.UUID, error) {
	out := []uuid.UUID{}
	for id, r := range m.requests {
		mine := userID == nil || (r.UserID != nil && *r.UserID == *userID)
		if r.State == domain.StateHeld && r.CreatedAt.Before(before) && mine && len(out) < limit {
			out = append(out, id)
		}
	}
	return out, nil
}

type memBudget struct{ *memStore }

func (m memBudget) Month(_ context.Context, month time.Time) (domain.Spend, error) {
	return m.months[month], nil
}

func (m memBudget) Reserve(_ context.Context, month time.Time, add, limit domain.Spend) (domain.Spend, bool, error) {
	if m.beforeReserve != nil {
		m.beforeReserve()
	}
	used := m.months[month]
	if !used.Fits(add, limit) {
		return domain.Spend{}, false, nil
	}
	m.months[month] = domain.Spend{Trial: used.Trial + add.Trial, Total: used.Total + add.Total}
	return m.months[month], true, m.mustBeInTx()
}

func (m memBudget) AlertedStep(_ context.Context, month time.Time, limit int64) (int, error) {
	if m.alerted[month].limit != limit {
		return 0, nil
	}
	return m.alerted[month].step, nil
}

func (m memBudget) SetAlertedStep(ctx context.Context, month time.Time, limit int64, step int) error {
	before, err := m.AlertedStep(ctx, month, limit)
	m.alerted[month] = memAlert{limit, max(before, step)}
	return err
}

func (m memBudget) Adjust(_ context.Context, month time.Time, by domain.Spend) error {
	used := m.months[month]
	m.months[month] = domain.Spend{Trial: used.Trial + by.Trial, Total: used.Total + by.Total}
	return m.mustBeInTx()
}

type memAccounts map[uuid.UUID]domain.AccountStatus

func (a memAccounts) Status(_ context.Context, id uuid.UUID) (domain.AccountStatus, error) {
	return a[id], nil
}

type plainHasher struct{}

func (plainHasher) Hash(address string) string { return "hashed:" + address }

// bench is a service on a memStore with a clock the test moves.
type bench struct {
	*Service
	t      *testing.T
	store  *memStore
	people memAccounts
	owner  *memOwner
	list   *memList
	clock  time.Time
}

func newBench(t *testing.T, change ...func(*Settings)) *bench {
	t.Helper()
	settings := Settings{
		Configured: true,
		Model:      "test-model",
		Budget:     domain.Spend{Trial: 5_000_000, Total: 50_000_000},

		Payment:      domain.BankAccount{Bank: "MBBank", Number: "0123456789", Holder: "NGUYEN VAN A"},
		SupportEmail: "help@ezcv.test",
	}
	for _, c := range change {
		c(&settings)
	}
	store := newMemStore()
	b := &bench{t: t, store: store, people: memAccounts{}, owner: &memOwner{}, list: &memList{}, clock: time.Date(2026, 12, 25, 3, 0, 0, 0, time.UTC)}
	b.Service = NewService(Deps{
		UoW: store, Accounts: b.people, Credits: store, Requests: memRequests{store}, Budget: memBudget{store},
		Addresses: plainHasher{}, Grants: store,
		Orders: memOrders{store}, Transactions: memTransfers{store}, TransferList: b.list, Owner: b.owner,
	}, settings)
	b.now = func() time.Time { return b.clock }
	return b
}

// person is a confirmed account whose free credits were decided long ago.
func (b *bench) person(free, paid int) uuid.UUID {
	b.t.Helper()
	id := uuid.New()
	b.people[id] = domain.AccountStatus{Registered: true, EmailConfirmed: true, Email: id.String() + "@example.com"}
	decided := b.clock.AddDate(0, -1, 0)
	b.store.accounts[id] = domain.CreditAccount{UserID: id, TrialDecidedAt: &decided}
	b.credit(id, domain.KindFree, free)
	b.credit(id, domain.KindPaid, paid)
	return id
}

func (b *bench) credit(id uuid.UUID, kind domain.Kind, n int) {
	b.t.Helper()
	if n == 0 {
		return
	}
	err := b.store.WithinTransaction(b.t.Context(), func(ctx context.Context) error {
		return b.store.AddEntry(ctx, domain.Entry{UserID: id, Kind: kind, Delta: n, Reason: domain.ReasonGrant, At: b.clock})
	})
	if err != nil {
		b.t.Fatal(err)
	}
}

func (b *bench) hold(id uuid.UUID) uuid.UUID {
	b.t.Helper()
	req, err := b.Hold(b.t.Context(), id, domain.FeatureChat)
	if err != nil {
		b.t.Fatalf("Hold: %v", err)
	}
	return req
}

func (b *bench) settle(req uuid.UUID, delivered bool, cost int64) {
	b.t.Helper()
	if err := b.Settle(b.t.Context(), req, delivered, domain.Usage{InputTokens: 10, OutputTokens: 5, CostMicros: cost}); err != nil {
		b.t.Fatalf("Settle: %v", err)
	}
}

func (b *bench) overview(id uuid.UUID) Overview {
	b.t.Helper()
	o, err := b.Overview(b.t.Context(), id, "203.0.113.7")
	if err != nil {
		b.t.Fatalf("Overview: %v", err)
	}
	return o
}

func (b *bench) month() domain.Spend { return b.store.months[domain.MonthOf(b.clock)] }

// refused expects Hold and Overview to give the same reason, and nothing to change.
func (b *bench) refused(id uuid.UUID, code string) *errs.Error {
	b.t.Helper()
	before := b.store.clone()
	_, err := b.Hold(b.t.Context(), id, domain.FeatureChat)
	e, ok := errs.As(err)
	if !ok || e.Code != code {
		b.t.Fatalf("Hold = %v, want %s", err, code)
	}
	if len(b.store.entries) != len(before.entries) || len(b.store.requests) != len(before.requests) ||
		b.store.accounts[id].Balance != before.accounts[id].Balance || !maps.Equal(b.store.months, before.months) {
		b.t.Fatalf("a refused Hold changed something")
	}
	if o := b.overview(id); o.Available || o.Reason != code || o.Next != "" {
		b.t.Fatalf("Overview = %+v, want %s", o, code)
	}
	return e
}
