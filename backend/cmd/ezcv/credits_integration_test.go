//go:build integration

package main

import (
	"bytes"
	"context"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/infra"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
)

type books struct {
	t    *testing.T
	pool *pgxpool.Pool
}

func newBooks(t *testing.T) books {
	t.Helper()
	pool := pgtest.New(t)
	t.Setenv("APP_ENV", "development")
	t.Setenv("DATABASE_URL", pool.Config().ConnString())
	t.Setenv("DATABASE_DIRECT_URL", "")
	return books{t, pool}
}

func (b books) exec(sql string, args ...any) {
	b.t.Helper()
	if _, err := b.pool.Exec(b.t.Context(), sql, args...); err != nil {
		b.t.Fatalf("%s: %v", sql, err)
	}
}

func (b books) number(sql string, args ...any) (n int64) {
	b.t.Helper()
	if err := b.pool.QueryRow(b.t.Context(), sql, args...).Scan(&n); err != nil {
		b.t.Fatalf("%s: %v", sql, err)
	}
	return n
}

func (b books) user(email string) uuid.UUID {
	b.t.Helper()
	id := uuid.New()
	b.exec(`INSERT INTO users (id, email, username, password_hash, name) VALUES ($1::uuid, $2, $1::text, 'x', 'x')`, id, email)
	return id
}

// order and transfer store what the webhook would have stored.
func (b books) order(user uuid.UUID, code string) uuid.UUID {
	b.t.Helper()
	id := uuid.New()
	b.exec(`INSERT INTO credit_orders (id, user_id, code, pack, price_vnd, credits, created_at)
		VALUES ($1, $2, $3, 'small', 25000, 30, now())`, id, user, code)
	return id
}

func (b books) transfer(order *uuid.UUID, amount int64, state, reason string, credits int, content, at string) uuid.UUID {
	b.t.Helper()
	id := uuid.New()
	b.exec(`INSERT INTO bank_transactions (id, provider, source, provider_tx_id, account, amount_vnd, content, order_id, state,
			attention_reason, credits_granted, occurred_at, created_at)
		VALUES ($1::uuid, 'sepay', 'webhook', $1::text, '0123', $2, $3, $4, $5, NULLIF($6, ''), $7, $8::timestamptz, now())`,
		id, amount, content, order, state, reason, credits, at)
	return id
}

// entry changes a balance as the service does, with its history.
func (b books) entry(user uuid.UUID, delta int, reason domain.EntryReason, transfer *uuid.UUID) {
	b.t.Helper()
	credits := infra.NewPostgresCreditRepo(b.pool)
	err := postgres.NewTxManager(b.pool).WithinTransaction(b.t.Context(), func(ctx context.Context) error {
		if _, err := credits.LockAccount(ctx, user); err != nil {
			return err
		}
		return credits.AddEntry(ctx, domain.Entry{UserID: user, Kind: domain.KindPaid, Delta: delta, Reason: reason, TransactionID: transfer, At: time.Now()})
	})
	if err != nil {
		b.t.Fatal(err)
	}
}

// bought gives a user the credits of a transfer, as the webhook does.
func (b books) bought(user, transfer uuid.UUID, credits int) {
	b.t.Helper()
	b.entry(user, credits, domain.ReasonPurchase, &transfer)
}

// snapshot is everything the commands may change.
func (b books) snapshot() (all string) {
	b.t.Helper()
	for _, table := range []string{"bank_transactions", "credit_orders", "credit_accounts", "credit_entries"} {
		var rows string
		if err := b.pool.QueryRow(b.t.Context(), `SELECT COALESCE(string_agg(x::text, E'\n' ORDER BY x::text), '') FROM `+table+` x`).Scan(&rows); err != nil {
			b.t.Fatal(err)
		}
		all += table + ":\n" + rows + "\n"
	}
	return all
}

// agree checks that every balance is the sum of its history.
func (b books) agree() {
	b.t.Helper()
	if n := b.number(`SELECT count(*) FROM credit_accounts a WHERE
		a.free_balance <> (SELECT COALESCE(sum(delta), 0) FROM credit_entries e WHERE e.user_id = a.user_id AND e.kind = 'free') OR
		a.paid_balance <> (SELECT COALESCE(sum(delta), 0) FROM credit_entries e WHERE e.user_id = a.user_id AND e.kind = 'paid')`); n != 0 {
		b.t.Fatalf("%d balances differ from their history", n)
	}
}

// ezcv runs a command, and checks what holds after each: the balances agree
// with their history, and what was refused changed nothing.
func (b books) ezcv(args ...string) result {
	b.t.Helper()
	before := b.snapshot()
	r := ezcv(args...)
	b.agree()
	if r.code != 0 && b.snapshot() != before {
		b.t.Fatalf("ezcv %v exited %d and changed something", args, r.code)
	}
	return r
}

func (b books) paid(user uuid.UUID) int64 {
	b.t.Helper()
	return b.number(`SELECT COALESCE(sum(paid_balance), 0) FROM credit_accounts WHERE user_id = $1`, user)
}

type result struct {
	code        int
	out, errOut string
}

func ezcv(args ...string) result {
	var out, errb bytes.Buffer
	code := run(context.Background(), append([]string{"credits"}, args...), &out, &errb)
	return result{code, out.String(), errb.String()}
}

func (b books) expect(r result, code int, parts ...string) result {
	b.t.Helper()
	text := r.out
	if code != 0 {
		text = r.errOut
	}
	if r.code != code {
		b.t.Fatalf("code = %d, want %d; stdout %q, stderr %q", r.code, code, r.out, r.errOut)
	}
	for _, part := range parts {
		if !strings.Contains(text, part) {
			b.t.Errorf("%q is missing in %q", part, text)
		}
	}
	return r
}

func TestCredits_Unmatched(t *testing.T) {
	b := newBooks(t)
	b.expect(b.ezcv("unmatched"), 0, "No transfer needs your attention.")

	buyer := b.user("buyer@example.com")
	order := b.order(buyer, "EZCVAAAAAAAA")
	b.transfer(&order, 25_000, "credited", "", 30, "paid", "2026-12-25T01:00:00Z")
	later := b.transfer(nil, 500, "attention", "no_order", 0, "xin chào\nbạn", "2026-12-25T03:05:00Z")
	first := b.transfer(&order, 1_025_000, "attention", "excess", 30, "CT EZCVAAAAAAAA", "2026-12-24T18:00:00Z")
	r := b.expect(b.ezcv("unmatched"), 0,
		"2 transfers", later.String(), first.String(), "2026-12-25 01:00", "2026-12-25 10:05", "1,025,000 VND", "500 VND",
		"more than the price", "no known order code", "EZCVAAAAAAAA", "buyer@example.com", "30 granted", "gave 30",
		"xin chào bạn")
	if strings.Index(r.out, first.String()) > strings.Index(r.out, later.String()) {
		t.Errorf("newest is not last: %s", r.out)
	}
}

func TestCredits_GrantAndRefund(t *testing.T) {
	b := newBooks(t)
	user := b.user("a@example.com")
	order := b.order(user, "EZCVBBBBBBBB")
	short := b.transfer(&order, 10_000, "attention", "short", 0, "x", "2026-12-25T03:00:00Z")

	b.expect(b.ezcv("grant", "--email", "nobody@example.com", "--credits", "5", "--note", "n"), 2, "no registered account")
	b.expect(b.ezcv("grant", "--email", "a@example.com", "--credits", "0", "--note", "n"), 2, "1 or more")
	b.expect(b.ezcv("grant", "--email", "a@example.com", "--credits", "-3", "--note", "n"), 2, "1 or more")
	b.expect(b.ezcv("grant", "--email", "a@example.com", "--credits", "5", "--note", " "), 2, "note")
	b.expect(b.ezcv("grant", "--email", "a@example.com", "--credits", "1001", "--note", "n"), 2, "--yes")
	b.expect(b.ezcv("grant", "--email", "a@example.com", "--credits", "5", "--note", "n", "--transaction", uuid.NewString()), 2, "no transfer")
	if n := b.number(`SELECT count(*) FROM credit_entries`) + b.number(`SELECT count(*) FROM credit_accounts`); n != 0 {
		t.Fatalf("a refused grant changed something: %d rows", n)
	}

	b.expect(b.ezcv("grant", "--email", "A@Example.com ", "--credits", "12", "--note", "paid too little", "--transaction", short.String()), 0,
		"Gave 12 credits to a@example.com", "12 paid credits", short.String()+" is settled")
	if n := b.number(`SELECT count(*) FROM bank_transactions WHERE state = 'settled' AND credits_granted = 12 AND owner_note = 'paid too little'`); n != 1 {
		t.Fatal("not settled")
	}
	if n := b.number(`SELECT count(*) FROM credit_orders WHERE paid_at IS NOT NULL`); n != 1 {
		t.Fatal("the order is not paid")
	}
	b.expect(b.ezcv("grant", "--email", "a@example.com", "--credits", "12", "--note", "n", "--transaction", short.String(), "--yes"), 2, "settled already")
	b.expect(b.ezcv("grant", "--email", "a@example.com", "--credits", "2", "--note", "a gift"), 0, "Gave 2 credits", "14 paid credits")
	b.expect(b.ezcv("grant", "--email", "a@example.com", "--credits", "2", "--note", "a gift"), 2, "--again")
	b.expect(b.ezcv("grant", "--email", "a@example.com", "--credits", "2", "--note", "a gift", "--yes"), 2, "--again")
	b.expect(b.ezcv("grant", "--email", "a@example.com", "--credits", "2", "--note", "a gift", "--again"), 0, "16 paid credits")

	full := b.transfer(&order, 25_000, "credited", "", 30, "x", "2026-12-25T03:00:00Z")
	b.bought(user, full, 30)
	b.expect(b.ezcv("grant", "--email", "a@example.com", "--credits", "1", "--note", "n", "--transaction", full.String()), 2, "30 credits already")
	b.entry(user, -21, domain.ReasonHold, nil) // Used meanwhile.
	b.expect(b.ezcv("refund", "--transaction", full.String(), "--note", "asked"), 0,
		"Took back 25 of the 30 credits", "send 25,000 VND back", "your bank", "EZCVBBBBBBBB", "a@example.com",
		"2026-12-25 10:00", "may still return one credit")
	b.expect(b.ezcv("refund", "--transaction", full.String(), "--note", "asked"), 2, "refunded already")
	b.expect(b.ezcv("refund", "--transaction", uuid.NewString(), "--note", "asked"), 2, "no transfer")
	if n := b.paid(user); n != 0 {
		t.Fatalf("balance = %d", n)
	}
	// What was settled by hand can be refunded too.
	b.entry(user, 40, domain.ReasonPurchase, nil)
	b.expect(b.ezcv("refund", "--transaction", short.String(), "--note", "n"), 0, "Took back 12 of the 12 credits")
	if n := b.paid(user); n != 28 {
		t.Fatalf("balance = %d", n)
	}

	// Nothing to take: the account was deleted meanwhile.
	gone := b.user("gone@example.com")
	other := b.order(gone, "EZCVCCCCCCCC")
	lost := b.transfer(&other, 25_000, "credited", "", 30, "x", "2026-12-25T03:00:00Z")
	b.bought(gone, lost, 30)
	b.exec(`DELETE FROM users WHERE id = $1`, gone)
	b.expect(b.ezcv("grant", "--email", "gone@example.com", "--credits", "1", "--note", "n", "--transaction", lost.String()), 2, "no registered account")
	b.expect(b.ezcv("refund", "--transaction", lost.String(), "--note", "n"), 0, "Took back 0 of the 30 credits")
}

// Two people run the same command at the same moment.
func TestCredits_AtTheSameMoment(t *testing.T) {
	b := newBooks(t)
	for round := range 5 {
		email := uuid.NewString() + "@example.com"
		user := b.user(email)
		transfer := b.transfer(nil, 25_000, "attention", "no_order", 0, "x", "2026-12-25T03:00:00Z")
		twice := func(name string, args ...string) {
			t.Helper()
			var results [2]result
			var wg sync.WaitGroup
			for i := range results {
				wg.Add(1)
				go func() {
					defer wg.Done()
					results[i] = ezcv(args...)
				}()
			}
			wg.Wait()
			if codes := results[0].code + results[1].code; codes != 2 {
				t.Fatalf("round %d, %s: %+v", round, name, results)
			}
		}
		twice("gift", "grant", "--email", email, "--credits", "3", "--note", "gift")
		if n := b.paid(user); n != 3 {
			t.Fatalf("after gifts: %d", n)
		}
		twice("settle", "grant", "--email", email, "--credits", "30", "--note", "n", "--transaction", transfer.String())
		if n := b.paid(user); n != 33 {
			t.Fatalf("after settling: %d", n)
		}
		bought := b.transfer(nil, 25_000, "credited", "", 10, "x", "2026-12-25T03:00:00Z")
		b.bought(user, bought, 10)
		twice("refund", "refund", "--transaction", bought.String(), "--note", "n")
		if n := b.paid(user); n != 33 {
			t.Fatalf("after refunds: %d", n)
		}
		twice("large gift", "grant", "--email", email, "--credits", "2000", "--note", "large", "--yes")
		if n := b.paid(user); n != 2033 {
			t.Fatalf("after large gifts: %d", n)
		}
		twice("refund of a settled one", "refund", "--transaction", transfer.String(), "--note", "n")
		if n := b.paid(user); n != 2003 {
			t.Fatalf("after refunding the settled one: %d", n)
		}
		open := b.transfer(nil, 25_000, "attention", "no_order", 0, "x", "2026-12-25T03:00:00Z")
		twice("dismiss", "dismiss", "--transaction", open.String(), "--note", "n")
		contested := b.transfer(nil, 25_000, "attention", "no_order", 0, "x", "2026-12-25T03:00:00Z")
		var both [2]result
		var wg sync.WaitGroup
		for i, args := range [][]string{
			{"dismiss", "--transaction", contested.String(), "--note", "n"},
			{"grant", "--email", email, "--credits", "7", "--note", "n", "--transaction", contested.String()},
		} {
			wg.Add(1)
			go func() {
				defer wg.Done()
				both[i] = ezcv(args...)
			}()
		}
		wg.Wait()
		want := int64(2003)
		if both[1].code == 0 {
			want += 7
		}
		if both[0].code+both[1].code != 2 || b.paid(user) != want {
			t.Fatalf("round %d, dismiss against grant: %+v, %d", round, both, b.paid(user))
		}
		b.agree()
	}
}

func TestCredits_Report(t *testing.T) {
	b := newBooks(t)
	b.expect(b.ezcv("report", "--month", "2026-12"), 0,
		"2026-12", "received:                  0 VND (0 transfers)", "credits sold:              0",
		"credits used:              0 (free 0, paid 0)", "AI cost:                   0.0000 USD", "average per spent credit:  0.000000 USD")

	// December in Vietnam runs from 30 November 17:00 to 31 December 17:00 UTC.
	b.transfer(nil, 25_000, "credited", "", 30, "x", "2026-11-30T17:00:00Z")
	b.transfer(nil, 59_000, "settled", "short", 80, "x", "2026-12-31T16:59:59Z")
	b.transfer(nil, 99_000, "refunded", "", 150, "x", "2026-12-10T00:00:00Z")
	b.transfer(nil, 7_000, "attention", "possible_repeat", 0, "x", "2026-12-10T00:00:00Z")
	b.transfer(nil, 1_000, "credited", "", 1, "x", "2026-11-30T16:59:59Z")
	b.transfer(nil, 2_000, "credited", "", 2, "x", "2026-12-31T17:00:00Z")
	request := func(month, kind, state string, cost int) {
		b.exec(`INSERT INTO ai_requests (id, feature, kind, state, month, model, cost_micros, created_at)
			VALUES ($1, 'chat', $2, $3, $4::date, 'm', $5, now())`, uuid.New(), kind, state, month, cost)
	}
	request("2026-12-01", "free", "spent", 3_000)
	request("2026-12-01", "paid", "spent", 4_000)
	request("2026-12-01", "paid", "spent", 4_000)
	request("2026-12-01", "paid", "returned", 1_000)
	request("2026-12-01", "unlimited", "spent", 500)
	request("2026-11-01", "paid", "spent", 9_999)

	b.expect(b.ezcv("report", "--month", "2026-12"), 0,
		"received:                  84,000 VND (2 transfers)",
		"refunded:                  99,000 VND (1 transfer)",
		"possible repeats:          7,000 VND (1 transfer), not in received",
		"credits sold:              110",
		"credits used:              3 (free 1, paid 2)",
		"credits returned:          1",
		"AI cost:                   0.0125 USD",
		"average per spent credit:  0.004000 USD")
	b.expect(b.ezcv("report"), 0, "month:")
	b.expect(b.ezcv("report", "--month", "2026-13"), 2, "YYYY-MM")
}

func TestCredits_OtherAccount(t *testing.T) {
	b := newBooks(t)
	buyer, friend := b.user("buyer@example.com"), b.user("friend@example.com")
	order := b.order(buyer, "EZCVDDDDDDDD")
	short := b.transfer(&order, 10_000, "attention", "short", 0, "x", "2026-12-25T03:00:00Z")
	grant := []string{"grant", "--email", "friend@example.com", "--credits", "2000", "--note", "n", "--transaction", short.String()}
	b.expect(b.ezcv(grant...), 2, "--yes", "--other-account", "buyer@example.com", "EZCVDDDDDDDD")
	b.expect(b.ezcv(append(grant, "--yes")...), 2, "buyer@example.com", "--other-account")
	b.expect(b.ezcv(append(grant, "--yes", "--other-account")...), 0, "friend@example.com")
	if n := b.number(`SELECT count(*) FROM credit_orders WHERE paid_at IS NOT NULL`); n != 0 || b.paid(friend) != 2000 || b.paid(buyer) != 0 {
		t.Fatalf("%d orders paid; %d and %d", n, b.paid(friend), b.paid(buyer))
	}
}

func TestCredits_Find(t *testing.T) {
	b := newBooks(t)
	user := b.user("a@example.com")
	order := b.order(user, "EZCVEEEEEEEE")
	full := b.transfer(&order, 25_000, "credited", "", 30, "x", "2026-12-25T03:00:00Z")
	b.bought(user, full, 30)
	other := b.transfer(nil, 500, "attention", "no_order", 0, "x", "2026-12-25T03:00:00Z")
	for _, args := range [][]string{{"--order", "ezcv eeee eeee"}, {"--email", "A@Example.com"}} {
		r := b.expect(b.ezcv(append([]string{"find"}, args...)...), 0, full.String(), "2026-12-25 10:00", "25,000 VND", "credited", "30", "EZCVEEEEEEEE")
		if strings.Contains(r.out, other.String()) {
			t.Errorf("another transfer: %s", r.out)
		}
	}
	// A gift for a transfer of nobody's order is found by the address too.
	b.expect(b.ezcv("grant", "--email", "a@example.com", "--credits", "1", "--note", "n", "--transaction", other.String()), 0)
	b.expect(b.ezcv("find", "--email", "a@example.com"), 0, other.String(), "settled")
	b.expect(b.ezcv("find", "--order", "EZCVZZZZZZZZ"), 0, "No transfer found.")
	b.expect(b.ezcv("find", "--order", "hello"), 2, "order code")
	b.expect(b.ezcv("find", "--email", "nobody@example.com"), 2, "no registered account")
}

func TestCredits_Dismiss(t *testing.T) {
	b := newBooks(t)
	user := b.user("a@example.com")
	order := b.order(user, "EZCVFFFFFFFF")
	short := b.transfer(&order, 10_000, "attention", "short", 0, "x", "2026-12-25T03:00:00Z")
	excess := b.transfer(&order, 60_000, "attention", "excess", 30, "x", "2026-12-25T04:00:00Z")
	b.bought(user, excess, 30)
	// What the order's other transfers gave leaves out refunded ones.
	b.transfer(&order, 25_000, "refunded", "", 80, "x", "2026-12-25T05:00:00Z")
	b.expect(b.ezcv("unmatched"), 0, "its other transfers gave 30 credits")
	b.expect(b.ezcv("dismiss", "--transaction", short.String(), "--note", "my own money"), 0, short.String()+" is dismissed", "10,000 VND")
	b.expect(b.ezcv("dismiss", "--transaction", short.String(), "--note", "n"), 2, "dismissed already")
	b.expect(b.ezcv("refund", "--transaction", short.String(), "--note", "n"), 2, "dismissed already")
	r := b.expect(b.ezcv("unmatched"), 0, excess.String())
	if strings.Contains(r.out, short.String()) {
		t.Errorf("a dismissed transfer is listed: %s", r.out)
	}
	if n := b.number(`SELECT count(*) FROM bank_transactions WHERE state = 'dismissed' AND owner_note = 'my own money'`); n != 1 {
		t.Fatal("not dismissed")
	}
}

// Only the surplus was sent back: the books keep the money and the credits.
func TestCredits_DismissSurplus(t *testing.T) {
	b := newBooks(t)
	user := b.user("a@example.com")
	order := b.order(user, "EZCVFFFFFFFF")
	excess := b.transfer(&order, 60_000, "attention", "excess", 30, "x", "2026-12-25T04:00:00Z")
	b.bought(user, excess, 30)
	report := b.expect(b.ezcv("report", "--month", "2026-12"), 0, "60,000 VND (1 transfer)", "credits sold:              30").out
	b.expect(b.ezcv("dismiss", "--transaction", excess.String(), "--note", "sent 35,000 back"), 0,
		excess.String()+" is settled", "60,000 VND", "30 credits it gave stay")
	if after := b.ezcv("report", "--month", "2026-12").out; after != report {
		t.Errorf("the report changed:\n%s\nbefore:\n%s", after, report)
	}
	if n := b.number(`SELECT count(*) FROM bank_transactions WHERE state = 'settled' AND credits_granted = 30 AND owner_note = 'sent 35,000 back'`); n != 1 || b.paid(user) != 30 {
		t.Fatalf("%d settled, balance %d", n, b.paid(user))
	}
	b.expect(b.ezcv("unmatched"), 0, "No transfer needs your attention")
	b.expect(b.ezcv("dismiss", "--transaction", excess.String(), "--note", "n"), 2, "settled already")
	b.expect(b.ezcv("refund", "--transaction", excess.String(), "--note", "asked by mail"), 0, "Took back 30 of the 30",
		"Earlier note: sent 35,000 back", "Send 60,000 VND back in your bank, less what you sent back for the surplus already")
	if n := b.number(`SELECT count(*) FROM bank_transactions WHERE state = 'refunded' AND owner_note = 'sent 35,000 back; refund: asked by mail'`); n != 1 {
		t.Errorf("%d refunded with both notes", n)
	}
	b.agree()
}

// The month the commands work in, so the test makes everything now.
func TestCredits_ReportAfterCommands(t *testing.T) {
	b := newBooks(t)
	now := time.Now().UTC().Format(time.RFC3339Nano)
	user, gone := b.user("a@example.com"), b.user("gone@example.com")
	order, goneOrder := b.order(user, "EZCVGGGGGGGG"), b.order(gone, "EZCVHHHHHHHH")
	excess := b.transfer(&order, 40_000, "attention", "excess", 30, "x", now)
	b.bought(user, excess, 30)
	b.transfer(&order, 10_000, "attention", "short", 0, "x", now)
	private := b.transfer(nil, 500_000, "attention", "no_order", 0, "x", now)
	short := b.transfer(&order, 20_000, "attention", "short", 0, "x", now)
	lost := b.transfer(&goneOrder, 25_000, "credited", "", 30, "x", now)
	b.bought(gone, lost, 30)
	back := b.transfer(&order, 59_000, "credited", "", 80, "x", now)
	b.bought(user, back, 80)

	b.expect(b.ezcv("dismiss", "--transaction", private.String(), "--note", "n"), 0)
	b.expect(b.ezcv("grant", "--email", "a@example.com", "--credits", "20", "--note", "n", "--transaction", short.String()), 0)
	b.expect(b.ezcv("grant", "--email", "a@example.com", "--credits", "5", "--note", "gift"), 0)
	b.expect(b.ezcv("refund", "--transaction", back.String(), "--note", "n"), 0, "Took back 80 of the 80")
	b.exec(`DELETE FROM users WHERE id = $1`, gone)
	b.agree()

	// Received: excess, short, the settled one and the deleted account's.
	b.expect(b.ezcv("report"), 0,
		"received:                  95,000 VND (4 transfers)",
		"refunded:                  59,000 VND (1 transfer)",
		"credits sold:              80",
		"credits given:             5")
	if n := b.paid(user); n != 55 {
		t.Fatalf("balance = %d", n)
	}
}

func TestCredits_SaysWhichDatabase(t *testing.T) {
	b := newBooks(t)
	host, user := b.pool.Config().ConnConfig.Host, b.pool.Config().ConnConfig.User
	for _, args := range [][]string{{"unmatched"}, {"report"}, {"grant", "--email", "x@example.com", "--credits", "1", "--note", "n"}} {
		r := b.ezcv(args...)
		if !strings.Contains(r.errOut, "environment development, host "+host+":") || !strings.Contains(r.errOut, ", user "+user+"\n") || strings.Contains(r.errOut, "postgres:postgres") || strings.Contains(r.errOut, "password") {
			t.Errorf("%v: %q", args, r.errOut)
		}
	}
}
