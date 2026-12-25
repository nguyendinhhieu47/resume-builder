//go:build integration

package infra_test

import (
	"context"
	"fmt"
	"math/rand/v2"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/infra"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const reserve = domain.ReserveMicros

// everyone is a confirmed account with the address "<id>@example.com", unless
// the test names another.
type everyone map[uuid.UUID]string

func (e everyone) Status(_ context.Context, id uuid.UUID) (domain.AccountStatus, error) {
	email, ok := e[id]
	if !ok {
		email = id.String() + "@example.com"
	}
	return domain.AccountStatus{Registered: true, EmailConfirmed: true, Email: email}, nil
}

type stack struct {
	*app.Service
	t       *testing.T
	pool    *pgxpool.Pool
	tx      *postgres.TxManager
	credits *infra.PostgresCreditRepo
	emails  everyone
	mailbox *owner
	api     *listed
}

func newStack(t *testing.T, pool *pgxpool.Pool, change ...func(*app.Settings)) stack {
	t.Helper()
	settings := app.Settings{Configured: true, Model: "test-model", Budget: domain.Spend{Trial: 5_000_000, Total: 50_000_000},
		Payment: domain.BankAccount{Bank: "MBBank", Number: "0123456789", Holder: "NGUYEN VAN A"}, SupportEmail: "help@ezcv.test"}
	for _, c := range change {
		c(&settings)
	}
	s := stack{t: t, pool: pool, tx: postgres.NewTxManager(pool), credits: infra.NewPostgresCreditRepo(pool), emails: everyone{},
		mailbox: &owner{}, api: &listed{}}
	requests := infra.NewPostgresRequestRepo(pool)
	s.Service = app.NewService(app.Deps{
		UoW: s.tx, Accounts: s.emails, Credits: s.credits, Requests: requests, Budget: requests,
		Addresses: infra.NewAddressHasher("test-secret"),
		Grants:    infra.NewGrantCounter(ratelimit.NewPGStore(pool)),
		Orders:    infra.NewPostgresOrderRepo(pool), Transactions: infra.NewPostgresTransactionRepo(pool),
		TransferList: s.api, Owner: s.mailbox,
	}, settings)
	s.warmUp()
	return s
}

// warmUp opens every connection of the pool: otherwise parallel calls wait for
// new connections and run one after the other.
func (s stack) warmUp() {
	s.t.Helper()
	conns := make([]*pgxpool.Conn, s.pool.Config().MaxConns)
	for i := range conns {
		conn, err := s.pool.Acquire(s.t.Context())
		if err != nil {
			s.t.Fatal(err)
		}
		conns[i] = conn
	}
	for _, conn := range conns {
		conn.Release()
	}
}

func (s stack) exec(sql string, args ...any) {
	s.t.Helper()
	if _, err := s.pool.Exec(s.t.Context(), sql, args...); err != nil {
		s.t.Fatalf("%s: %v", sql, err)
	}
}

func (s stack) number(sql string, args ...any) int64 {
	s.t.Helper()
	var n int64
	if err := s.pool.QueryRow(s.t.Context(), sql, args...).Scan(&n); err != nil {
		s.t.Fatalf("%s: %v", sql, err)
	}
	return n
}

// user has paid credits and no claim to free ones.
func (s stack) user(paid int) uuid.UUID {
	s.t.Helper()
	id := uuid.New()
	s.exec(`INSERT INTO users (id, email, username, password_hash, name) VALUES ($1::uuid, $1::text || '@example.com', $1::text, 'x', 'x')`, id)
	s.exec(`INSERT INTO credit_accounts (user_id, trial_decided_at) VALUES ($1, now())`, id)
	if paid > 0 {
		s.add(id, domain.KindPaid, paid)
	}
	return id
}

func (s stack) add(id uuid.UUID, kind domain.Kind, delta int) {
	s.t.Helper()
	err := s.tx.WithinTransaction(s.t.Context(), func(ctx context.Context) error {
		if _, err := s.credits.LockAccount(ctx, id); err != nil {
			return err
		}
		return s.credits.AddEntry(ctx, domain.Entry{UserID: id, Kind: kind, Delta: delta, Reason: domain.ReasonGrant, At: time.Now()})
	})
	if err != nil {
		s.t.Fatalf("add credits: %v", err)
	}
}

func (s stack) hold(id uuid.UUID) uuid.UUID {
	s.t.Helper()
	req, err := s.Hold(s.t.Context(), id, domain.FeatureChat)
	if err != nil {
		s.t.Fatalf("Hold: %v", err)
	}
	return req
}

func (s stack) age(req uuid.UUID, by time.Duration) {
	s.t.Helper()
	s.exec(`UPDATE ai_requests SET created_at = created_at - make_interval(secs => $2) WHERE id = $1`, req, by.Seconds())
}

// booksAgree checks that balances are the sum of their history, and the months
// the sum of what their requests cost or have reserved.
func (s stack) booksAgree() {
	s.t.Helper()
	if n := s.number(`
		SELECT count(*) FROM credit_accounts a
		WHERE a.free_balance <> (SELECT COALESCE(sum(delta), 0) FROM credit_entries e WHERE e.user_id = a.user_id AND e.kind = 'free')
		   OR a.paid_balance <> (SELECT COALESCE(sum(delta), 0) FROM credit_entries e WHERE e.user_id = a.user_id AND e.kind = 'paid')`); n != 0 {
		s.t.Errorf("%d balances differ from their history", n)
	}
	if n := s.number(`
		WITH cost AS (
			SELECT month, kind, CASE WHEN state = 'held' THEN $1::bigint ELSE cost_micros END AS micros FROM ai_requests
		)
		SELECT count(*) FROM ai_budget_months m
		WHERE m.total_micros <> (SELECT COALESCE(sum(micros), 0) FROM cost WHERE cost.month = m.month)
		   OR m.trial_micros <> (SELECT COALESCE(sum(micros), 0) FROM cost WHERE cost.month = m.month AND kind = 'free')`, reserve); n != 0 {
		s.t.Errorf("%d months differ from their requests", n)
	}
}

// together starts n calls at the same moment and returns their errors.
func together(n int, call func(i int) error) []error {
	out := make([]error, n)
	start := make(chan struct{})
	var wg sync.WaitGroup
	for i := range n {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			out[i] = call(i)
		}()
	}
	close(start)
	wg.Wait()
	return out
}

func code(err error) string {
	if e, ok := errs.As(err); ok {
		return e.Code
	}
	return ""
}

func TestHold_OneCreditTwentyTimesAtOnce(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	id := s.user(1)
	won := 0
	for _, err := range together(20, func(int) error {
		_, err := s.Hold(context.Background(), id, domain.FeatureChat)
		return err
	}) {
		switch {
		case err == nil:
			won++
		case code(err) != domain.CodeCreditsExhausted:
			t.Errorf("Hold = %v", err)
		}
	}
	if won != 1 {
		t.Fatalf("%d holds succeeded, want 1", won)
	}
	if n := s.number(`SELECT count(*) FROM ai_requests`); n != 1 {
		t.Fatalf("%d requests", n)
	}
	s.booksAgree()
}

func TestHold_BudgetTwentyTimesAtOnce(t *testing.T) {
	s := newStack(t, pgtest.New(t), func(set *app.Settings) { set.Budget = domain.Spend{Trial: 2 * reserve, Total: 5 * reserve} })
	people := make([]uuid.UUID, 20)
	for i := range people {
		people[i] = s.user(1)
		s.add(people[i], domain.KindFree, 1)
	}
	won := 0
	for _, err := range together(len(people), func(i int) error {
		_, err := s.Hold(context.Background(), people[i], domain.FeatureChat)
		return err
	}) {
		switch {
		case err == nil:
			won++
		case code(err) != domain.CodeBudgetReached:
			t.Errorf("Hold = %v", err)
		}
	}
	// Two free ones, then paid ones up to the total.
	if free := s.number(`SELECT count(*) FROM ai_requests WHERE kind = 'free'`); won != 5 || free != 2 {
		t.Fatalf("%d holds, %d free; want 5 and 2", won, free)
	}
	s.booksAgree()
}

func TestReserve_NothingFitsANewMonth(t *testing.T) {
	for name, budget := range map[string]domain.Spend{"no total": {}, "no trial": {Total: 5 * reserve}} {
		s := newStack(t, pgtest.New(t), func(set *app.Settings) { set.Budget = budget })
		repo := infra.NewPostgresRequestRepo(s.pool)
		_, ok, err := repo.Reserve(t.Context(), domain.MonthOf(time.Now()), domain.KindFree.Cost(reserve), budget)
		if err != nil || ok {
			t.Errorf("%s: Reserve = %v, %v", name, ok, err)
		}
	}
}

func TestSettle_TwiceAtOnceChangesTheBalanceOnce(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	id := s.user(5)
	for range 5 {
		req := s.hold(id)
		for _, err := range together(4, func(int) error {
			return s.Settle(context.Background(), req, false, domain.Usage{CostMicros: 700})
		}) {
			if err != nil {
				t.Fatalf("Settle: %v", err)
			}
		}
		if n := s.number(`SELECT paid_balance FROM credit_accounts WHERE user_id = $1`, id); n != 5 {
			t.Fatalf("balance = %d, want 5", n)
		}
	}
	if n := s.number(`SELECT total_micros FROM ai_budget_months`); n != 5*700 {
		t.Fatalf("month = %d", n)
	}
	s.booksAgree()
}

func TestBooksAgreeAfterRandomUse(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	people := make([]uuid.UUID, 4)
	for i := range people {
		people[i] = s.user(3)
		s.add(people[i], domain.KindFree, 3)
	}
	var mu sync.Mutex
	var open []uuid.UUID
	const workers, each = 8, 25
	for _, err := range together(workers, func(w int) error {
		ctx := context.Background()
		random := rand.New(rand.NewPCG(7, uint64(w))) //nolint:gosec // a repeatable test, no secret
		for range each {
			id := people[random.IntN(len(people))]
			switch random.IntN(8) {
			case 0, 1, 2:
				req, err := s.Hold(ctx, id, domain.FeatureAssist)
				if c := code(err); err != nil && c != domain.CodeCreditsExhausted && c != domain.CodePausedToday {
					return err
				}
				if err == nil {
					mu.Lock()
					open = append(open, req)
					mu.Unlock()
				}
			case 3, 4, 5:
				// Sometimes one that another worker settles too.
				mu.Lock()
				if len(open) == 0 {
					mu.Unlock()
					continue
				}
				req := open[random.IntN(len(open))]
				mu.Unlock()
				if err := s.Settle(ctx, req, random.IntN(2) == 0, domain.Usage{CostMicros: random.Int64N(30_000)}); err != nil {
					return err
				}
			case 6:
				if _, err := s.Overview(ctx, id, "203.0.113.7"); err != nil {
					return err
				}
				if _, err := s.pool.Exec(ctx, `UPDATE ai_requests SET created_at = created_at - interval '16 minutes'
					WHERE id = (SELECT id FROM ai_requests WHERE state = 'held' LIMIT 1 FOR UPDATE SKIP LOCKED)`); err != nil {
					return err
				}
				if _, err := s.ReleaseStale(ctx, time.Now()); err != nil {
					return err
				}
			case 7:
				err := s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
					if _, err := s.credits.LockAccount(txCtx, id); err != nil {
						return err
					}
					return s.credits.AddEntry(txCtx, domain.Entry{UserID: id, Kind: domain.KindPaid, Delta: 2, Reason: domain.ReasonPurchase, At: time.Now()})
				})
				if err != nil {
					return err
				}
			}
		}
		return nil
	}) {
		if err != nil {
			t.Error(err)
		}
	}
	for _, state := range []string{"spent", "returned"} {
		if s.number(`SELECT count(*) FROM ai_requests WHERE state = $1`, state) == 0 {
			t.Errorf("no request ended as %s: the test proves nothing", state)
		}
	}
	s.booksAgree()
}

func TestDailyPause_CountsReturnedAndHeld(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	today := domain.StartOfDay(time.Now())
	yesterday := today.Add(-time.Second)
	type rows struct {
		n           int
		state, kind string
		settled     *time.Time
		cost        int64
	}
	for name, tc := range map[string]struct {
		rows   []rows
		paused bool
	}{
		"ten returned today":          {[]rows{{10, "returned", "paid", &today, 100}}, true},
		"nine returned today":         {[]rows{{9, "returned", "paid", &today, 100}}, false},
		"ten returned yesterday":      {[]rows{{10, "returned", "paid", &yesterday, 100}}, false},
		"spent ones do not count":     {[]rows{{9, "returned", "free", &today, 100}, {5, "spent", "paid", &today, 100}}, false},
		"unlimited ones do not count": {[]rows{{9, "returned", "paid", &today, 100}, {5, "returned", "unlimited", &today, 100}, {5, "held", "unlimited", nil, 0}}, false},
		"ten held":                    {[]rows{{10, "held", "paid", nil, 0}}, true},
		"a few held":                  {[]rows{{4, "held", "free", nil, 0}}, false},
		"returned and held together":  {[]rows{{6, "returned", "paid", &today, 100}, {4, "held", "free", nil, 0}}, true},
		"ten that cost nothing":       {[]rows{{10, "returned", "paid", &today, 0}}, false},
		"nine and some for nothing":   {[]rows{{9, "returned", "paid", &today, 1}, {5, "returned", "paid", &today, 0}}, false},
	} {
		t.Run(name, func(t *testing.T) {
			id := s.user(5)
			for _, r := range tc.rows {
				s.exec(`INSERT INTO ai_requests (id, user_id, feature, kind, state, month, model, created_at, settled_at, cost_micros)
					SELECT gen_random_uuid(), $1, 'chat', $2, $3, $4::date, 'm', now(), $5::timestamptz, $7::bigint FROM generate_series(1, $6::int)`,
					id, r.kind, r.state, domain.MonthOf(time.Now()), r.settled, r.n, r.cost)
			}
			o, err := s.Overview(t.Context(), id, "203.0.113.7")
			if err != nil || (o.Reason == domain.CodePausedToday) != tc.paused {
				t.Fatalf("Overview = %+v, %v", o, err)
			}
			_, err = s.Hold(t.Context(), id, domain.FeatureChat)
			if tc.paused && code(err) != domain.CodePausedToday || !tc.paused && err != nil {
				t.Fatalf("Hold = %v", err)
			}
		})
	}
}

func TestHold_TwentyStartsAtOncePauseAfterTen(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	id := s.user(20)
	won := 0
	for _, err := range together(20, func(int) error {
		_, err := s.Hold(context.Background(), id, domain.FeatureChat)
		return err
	}) {
		switch {
		case err == nil:
			won++
		case code(err) != domain.CodePausedToday:
			t.Errorf("Hold = %v", err)
		}
	}
	if won != domain.MaxReturnsPerDay {
		t.Fatalf("%d holds succeeded, want %d", won, domain.MaxReturnsPerDay)
	}
	s.booksAgree()
}

// The database refuses what would enlarge a budget. A month somebody reset by
// hand must not keep a request from being settled.
func TestCostsNeverBelowZero(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	id := s.user(1)
	req := s.hold(id)
	for _, sql := range []string{
		`UPDATE ai_requests SET cost_micros = -1`,
		`UPDATE ai_budget_months SET trial_micros = -1`,
		`UPDATE ai_budget_months SET total_micros = -1`,
	} {
		if _, err := s.pool.Exec(t.Context(), sql); err == nil {
			t.Errorf("accepted: %s", sql)
		}
	}
	s.exec(`UPDATE ai_budget_months SET trial_micros = 0, total_micros = 0`)
	if err := s.Settle(t.Context(), req, false, domain.Usage{}); err != nil {
		t.Fatalf("Settle: %v", err)
	}
	if n := s.number(`SELECT paid_balance FROM credit_accounts WHERE user_id = $1`, id); n != 1 {
		t.Fatalf("balance = %d, want the credit back", n)
	}
	if n := s.number(`SELECT total_micros FROM ai_budget_months`); n != 0 {
		t.Fatalf("month = %d", n)
	}
}

func TestStaleHold_ReturnedOnce(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	mine, other := s.user(1), s.user(1)
	young, old, others := s.user(1), s.hold(mine), s.hold(other)
	s.age(s.hold(young), 14*time.Minute)
	s.age(old, 16*time.Minute)

	// The balance is read in two tabs while maintenance runs.
	var released int64
	for _, err := range together(3, func(i int) error {
		if i == 0 {
			n, err := s.ReleaseStale(context.Background(), time.Now())
			released = n
			return err
		}
		o, err := s.Overview(context.Background(), mine, "203.0.113.7")
		if err == nil && o.Paid != 1 {
			err = fmt.Errorf("overview = %+v", o)
		}
		return err
	}) {
		if err != nil {
			t.Error(err)
		}
	}
	if released > 1 {
		t.Errorf("released %d", released)
	}
	s.age(others, 16*time.Minute)
	for _, want := range []int64{1, 0} {
		if n, err := s.ReleaseStale(t.Context(), time.Now()); err != nil || n != want {
			t.Fatalf("ReleaseStale = %d, %v; want %d", n, err, want)
		}
	}
	if n := s.number(`SELECT count(*) FROM credit_entries WHERE reason = 'return'`); n != 2 {
		t.Fatalf("%d returns", n)
	}
	if n := s.number(`SELECT count(*) FROM ai_requests WHERE state = 'held' AND user_id = $1`, young); n != 1 {
		t.Fatal("a hold of 14 minutes was returned")
	}
	if n := s.number(`SELECT total_micros FROM ai_budget_months`); n != 3*reserve {
		t.Fatalf("month = %d, want every reservation kept", n)
	}
	s.booksAgree()
}

func TestBalanceNeverBelowZero(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	id := s.user(1)
	err := s.tx.WithinTransaction(t.Context(), func(ctx context.Context) error {
		if _, err := s.credits.LockAccount(ctx, id); err != nil {
			return err
		}
		return s.credits.AddEntry(ctx, domain.Entry{UserID: id, Kind: domain.KindPaid, Delta: -2, Reason: domain.ReasonRefund, At: time.Now()})
	})
	if err == nil {
		t.Fatal("two credits were taken from one")
	}
	if err := s.credits.AddEntry(t.Context(), domain.Entry{UserID: uuid.New(), Kind: domain.KindPaid, Delta: 1, Reason: domain.ReasonGrant, At: time.Now()}); err == nil {
		t.Fatal("credits were given to nobody")
	}
	s.booksAgree()
}

func TestTrial_AtOnce(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	newcomer := func(email string) uuid.UUID {
		id := s.user(0)
		s.exec(`DELETE FROM credit_accounts WHERE user_id = $1`, id)
		s.emails[id] = email
		return id
	}
	overview := func(people []uuid.UUID, ip string) {
		t.Helper()
		for _, err := range together(len(people), func(i int) error {
			_, err := s.Overview(context.Background(), people[i], ip)
			return err
		}) {
			if err != nil {
				t.Fatal(err)
			}
		}
	}
	given := func() int64 { return s.number(`SELECT count(*) FROM credit_entries WHERE reason = 'trial'`) }

	// One account in several tabs, then several accounts on one mailbox.
	one := newcomer("one@example.com")
	overview([]uuid.UUID{one, one, one, one}, "203.0.113.1")
	if n := given(); n != 1 {
		t.Fatalf("one account: %d grants", n)
	}
	overview([]uuid.UUID{newcomer("an@gmail.com"), newcomer("a.n@gmail.com"), newcomer("an+1@googlemail.com")}, "203.0.113.2")
	if n := given(); n != 2 {
		t.Fatalf("one mailbox: %d grants", n-1)
	}

	// What the first is told, and somebody whose mailbox had them, on every visit.
	late := newcomer("a.n+2@gmail.com")
	for id, usedBefore := range map[uuid.UUID]bool{one: false, late: true} {
		for range 2 {
			if o, err := s.Overview(t.Context(), id, "203.0.113.2"); err != nil || o.TrialUsedBefore != usedBefore || o.TrialPending {
				t.Fatalf("overview = %+v, %v; used before %v", o, err, usedBefore)
			}
		}
	}
	// Also once they are used up.
	s.add(one, domain.KindFree, -domain.FreeCredits)
	if o, err := s.Overview(t.Context(), one, "203.0.113.1"); err != nil || o.Free != 0 || o.TrialUsedBefore {
		t.Fatalf("overview = %+v, %v", o, err)
	}

	// Six accounts behind one address.
	var crowd []uuid.UUID
	for i := range 6 {
		crowd = append(crowd, newcomer(fmt.Sprintf("crowd-%d@example.com", i)))
	}
	overview(crowd, "203.0.113.3")
	if n := given(); n != 2+domain.MaxGrantsPerIP {
		t.Fatalf("one IP address: %d grants", n-2)
	}
	if n := s.number(`SELECT count(*) FROM credit_accounts WHERE user_id = ANY($1) AND trial_decided_at IS NULL`, crowd); n != 0 {
		t.Fatalf("%d accounts were created by a refused grant", n)
	}
	pending := 0
	for _, id := range crowd {
		o, err := s.Overview(t.Context(), id, "203.0.113.3")
		if err != nil || o.TrialPending != (o.Free == 0) || o.TrialUsedBefore {
			t.Fatalf("overview = %+v, %v", o, err)
		}
		if o.TrialPending {
			pending++
		}
	}
	if pending != 3 {
		t.Fatalf("%d are told to come back, want 3", pending)
	}
	overview(crowd, "203.0.113.4")
	if n := given(); n != 2+6 {
		t.Fatalf("from elsewhere: %d grants", n-2)
	}
	if n := s.number(`SELECT count(*) FROM trial_addresses WHERE address_hash LIKE '%@%' OR length(address_hash) <> 64`); n != 0 {
		t.Fatal("an address was stored in the clear")
	}

	// The mailbox stays remembered after the account is gone.
	s.exec(`DELETE FROM users WHERE id = $1`, one)
	overview([]uuid.UUID{newcomer("one@example.com")}, "203.0.113.5")
	if n := s.number(`SELECT count(*) FROM credit_entries WHERE reason = 'trial'`); n != 7 {
		t.Fatalf("%d grants left, want 7 of 8 and no new one", n)
	}
	s.booksAgree()
}

func TestAccountDeletedDuringARequest(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	id := s.user(2)
	returned, spent := s.hold(id), s.hold(id)
	s.exec(`DELETE FROM users WHERE id = $1`, id)
	if n := s.number(`SELECT (SELECT count(*) FROM credit_accounts) + (SELECT count(*) FROM credit_entries)`); n != 0 {
		t.Fatalf("%d rows of the account are left", n)
	}
	for req, delivered := range map[uuid.UUID]bool{returned: false, spent: true} {
		if err := s.Settle(t.Context(), req, delivered, domain.Usage{CostMicros: 400}); err != nil {
			t.Fatalf("Settle: %v", err)
		}
	}
	if n := s.number(`SELECT count(*) FROM ai_requests WHERE user_id IS NULL AND state <> 'held' AND cost_micros = 400`); n != 2 {
		t.Fatalf("%d requests kept, want 2", n)
	}
	if _, err := s.Hold(t.Context(), id, domain.FeatureChat); !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("Hold of a deleted account = %v", err)
	}
	s.booksAgree()

	free := newStack(t, s.pool, func(set *app.Settings) { set.Unlimited = true })
	if _, err := free.Hold(t.Context(), id, domain.FeatureChat); !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("unlimited Hold of a deleted account = %v", err)
	}
}

// Deleting an account while its requests start and end must never deadlock.
func TestAccountDeletedInParallel(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	for range 25 {
		id := s.user(10)
		held := []uuid.UUID{s.hold(id), s.hold(id), s.hold(id)}
		for i, err := range together(8, func(i int) error {
			ctx := context.Background()
			switch {
			case i < len(held):
				return s.Settle(ctx, held[i], false, domain.Usage{})
			case i < 6:
				req, err := s.Hold(ctx, id, domain.FeatureChat)
				if errs.IsKind(err, errs.KindNotFound) {
					return nil // deleted first
				}
				if err != nil {
					return err
				}
				return s.Settle(ctx, req, i%2 == 0, domain.Usage{CostMicros: 100})
			case i == 6:
				// As identity does it: lock the user, then delete.
				return s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
					db := postgres.Executor(txCtx, s.pool)
					if _, err := db.Exec(txCtx, `SELECT 1 FROM users WHERE id = $1 FOR UPDATE`, id); err != nil {
						return err
					}
					_, err := db.Exec(txCtx, `DELETE FROM users WHERE id = $1`, id)
					return err
				})
			default:
				_, err := s.Overview(ctx, id, "203.0.113.7")
				if errs.IsKind(err, errs.KindNotFound) {
					return nil
				}
				return err
			}
		}) {
			if err != nil {
				t.Fatalf("call %d: %v", i, err)
			}
		}
	}
	if n := s.number(`SELECT count(*) FROM ai_requests WHERE state = 'held'`); n != 0 {
		t.Fatalf("%d requests were never settled", n)
	}
	s.booksAgree()
}

func TestHistory_NamesPackAndFeature(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	id, other := s.user(0), s.user(1)
	order := uuid.New()
	s.exec(`INSERT INTO credit_orders (id, user_id, code, pack, price_vnd, credits, created_at) VALUES ($1, $2, 'EZCV7K2M9PQR', 'small', 25000, 30, now())`, order, id)
	err := s.tx.WithinTransaction(t.Context(), func(ctx context.Context) error {
		if _, err := s.credits.LockAccount(ctx, id); err != nil {
			return err
		}
		return s.credits.AddEntry(ctx, domain.Entry{UserID: id, Kind: domain.KindPaid, Delta: 30, Reason: domain.ReasonPurchase, OrderID: &order, At: time.Now()})
	})
	if err != nil {
		t.Fatal(err)
	}
	s.hold(other)
	if err := s.Settle(t.Context(), s.hold(id), true, domain.Usage{}); err != nil {
		t.Fatal(err)
	}
	if err := s.Settle(t.Context(), s.hold(id), false, domain.Usage{}); err != nil {
		t.Fatal(err)
	}

	page, err := s.History(t.Context(), id, 0)
	if err != nil || len(page.Items) != 3 || page.Next != 0 {
		t.Fatalf("history = %+v, %v", page, err)
	}
	back, used, bought := page.Items[0], page.Items[1], page.Items[2]
	if back.Reason != domain.ReasonReturn || back.Delta != 0 || back.Feature != domain.FeatureChat {
		t.Errorf("returned = %+v", back)
	}
	if used.Reason != domain.ReasonHold || used.Delta != -1 || used.Feature != domain.FeatureChat || used.Pack != "" || used.OrderCode != "" {
		t.Errorf("used = %+v", used)
	}
	if bought.Reason != domain.ReasonPurchase || bought.Delta != 30 || bought.Pack != domain.PackSmall || bought.OrderCode != "EZCV7K2M9PQR" || bought.Feature != "" {
		t.Errorf("bought = %+v", bought)
	}
	older, err := s.History(t.Context(), id, used.ID)
	if err != nil || len(older.Items) != 1 || older.Items[0].ID != bought.ID {
		t.Fatalf("older = %+v, %v", older, err)
	}
}

// The Supabase transaction pooler needs the simple protocol, which sends every
// value as text.
func TestSimpleProtocol(t *testing.T) {
	base := pgtest.New(t)
	cfg := base.Config()
	cfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol
	pool, err := pgxpool.NewWithConfig(t.Context(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	s := newStack(t, pool)
	id := s.user(0)
	s.exec(`DELETE FROM credit_accounts WHERE user_id = $1`, id)
	if o, err := s.Overview(t.Context(), id, "203.0.113.7"); err != nil || o.Free != domain.FreeCredits {
		t.Fatalf("Overview = %+v, %v", o, err)
	}
	if err := s.Settle(t.Context(), s.hold(id), false, domain.Usage{InputTokens: 9, OutputTokens: 8, CostMicros: 7}); err != nil {
		t.Fatal(err)
	}
	s.age(s.hold(id), time.Hour)
	if n, err := s.ReleaseStale(t.Context(), time.Now()); err != nil || n != 1 {
		t.Fatalf("ReleaseStale = %d, %v", n, err)
	}
	if page, err := s.History(t.Context(), id, 0); err != nil || len(page.Items) != 3 {
		t.Fatalf("History = %+v, %v", page, err)
	}
	s.booksAgree()
}

// Billing's tables belong to the system: a user's transaction cannot even read them.
func TestTablesAreLockedDown(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	id := s.user(1)
	for _, table := range []string{"credit_accounts", "credit_entries", "ai_requests", "ai_budget_months",
		"credit_orders", "bank_transactions", "trial_addresses"} {
		if n := s.number(`SELECT count(*) FROM pg_class WHERE oid = to_regclass($1) AND relrowsecurity`, table); n != 1 {
			t.Errorf("%s: row level security is off", table)
		}
		if n := s.number(`SELECT count(*) FROM pg_policies WHERE tablename = $1`, table); n != 0 {
			t.Errorf("%s has a policy", table)
		}
		err := s.tx.WithinUserTransaction(t.Context(), id, func(ctx context.Context) error {
			_, err := postgres.Executor(ctx, s.pool).Exec(ctx, "SELECT 1 FROM "+table)
			return err
		})
		if err == nil {
			t.Errorf("%s can be read by the user scope", table)
		}
	}
}
