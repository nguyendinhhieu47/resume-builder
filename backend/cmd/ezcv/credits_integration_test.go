//go:build integration

package main

import (
	"bytes"
	"context"
	"strings"
	"sync"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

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

// bought gives a user the credits of a transfer, as the webhook does.
func (b books) bought(user, transfer uuid.UUID, credits int) {
	b.t.Helper()
	b.exec(`INSERT INTO credit_accounts (user_id, paid_balance) VALUES ($1, $2)
		ON CONFLICT (user_id) DO UPDATE SET paid_balance = credit_accounts.paid_balance + $2`, user, credits)
	b.exec(`INSERT INTO credit_entries (user_id, kind, delta, reason, transaction_id, created_at)
		VALUES ($1, 'paid', $2, 'purchase', $3, now())`, user, credits, transfer)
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
	b.expect(ezcv("unmatched"), 0, "No transfer needs your attention.")

	buyer := b.user("buyer@example.com")
	order := b.order(buyer, "EZCVAAAAAAAA")
	b.transfer(&order, 25_000, "credited", "", 30, "paid", "2026-12-25T01:00:00Z")
	later := b.transfer(nil, 500, "attention", "no_order", 0, "xin chào\nbạn", "2026-12-25T03:05:00Z")
	first := b.transfer(&order, 1_025_000, "attention", "excess", 30, "CT EZCVAAAAAAAA", "2026-12-24T18:00:00Z")
	r := b.expect(ezcv("unmatched"), 0,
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

	b.expect(ezcv("grant", "--email", "nobody@example.com", "--credits", "5", "--note", "n"), 2, "no registered account")
	b.expect(ezcv("grant", "--email", "a@example.com", "--credits", "0", "--note", "n"), 2, "1 or more")
	b.expect(ezcv("grant", "--email", "a@example.com", "--credits", "-3", "--note", "n"), 2, "1 or more")
	b.expect(ezcv("grant", "--email", "a@example.com", "--credits", "5", "--note", " "), 2, "note")
	b.expect(ezcv("grant", "--email", "a@example.com", "--credits", "1001", "--note", "n"), 2, "--yes")
	b.expect(ezcv("grant", "--email", "a@example.com", "--credits", "5", "--note", "n", "--transaction", uuid.NewString()), 2, "no transfer")
	if n := b.number(`SELECT count(*) FROM credit_entries`) + b.number(`SELECT count(*) FROM credit_accounts`); n != 0 {
		t.Fatalf("a refused grant changed something: %d rows", n)
	}

	b.expect(ezcv("grant", "--email", "A@Example.com ", "--credits", "12", "--note", "paid too little", "--transaction", short.String()), 0,
		"Gave 12 credits to a@example.com", "12 paid credits", short.String()+" is settled")
	if n := b.number(`SELECT count(*) FROM bank_transactions WHERE state = 'settled' AND credits_granted = 12 AND owner_note = 'paid too little'`); n != 1 {
		t.Fatal("not settled")
	}
	if n := b.number(`SELECT count(*) FROM credit_orders WHERE paid_at IS NOT NULL`); n != 1 {
		t.Fatal("the order is not paid")
	}
	b.expect(ezcv("grant", "--email", "a@example.com", "--credits", "12", "--note", "n", "--transaction", short.String(), "--yes"), 2, "settled already")
	b.expect(ezcv("refund", "--transaction", short.String(), "--note", "n"), 2, "settled already")

	b.expect(ezcv("grant", "--email", "a@example.com", "--credits", "2", "--note", "a gift"), 0, "Gave 2 credits", "14 paid credits")
	b.expect(ezcv("grant", "--email", "a@example.com", "--credits", "2", "--note", "a gift"), 2, "--yes")

	full := b.transfer(&order, 25_000, "credited", "", 30, "x", "2026-12-25T03:00:00Z")
	b.bought(user, full, 30)
	b.expect(ezcv("grant", "--email", "a@example.com", "--credits", "1", "--note", "n", "--transaction", full.String()), 2, "30 credits already")
	b.exec(`UPDATE credit_accounts SET paid_balance = 25 WHERE user_id = $1`, user)
	b.expect(ezcv("refund", "--transaction", full.String(), "--note", "asked"), 0,
		"Took back 25 of the 30 credits", "send 25,000 VND back", "your bank")
	b.expect(ezcv("refund", "--transaction", full.String(), "--note", "asked"), 2, "refunded already")
	b.expect(ezcv("refund", "--transaction", uuid.NewString(), "--note", "asked"), 2, "no transfer")
	if n := b.paid(user); n != 0 {
		t.Fatalf("balance = %d", n)
	}

	// Nothing to take: the account was deleted meanwhile.
	gone := b.user("gone@example.com")
	other := b.order(gone, "EZCVCCCCCCCC")
	lost := b.transfer(&other, 25_000, "credited", "", 30, "x", "2026-12-25T03:00:00Z")
	b.bought(gone, lost, 30)
	b.exec(`DELETE FROM users WHERE id = $1`, gone)
	b.expect(ezcv("grant", "--email", "gone@example.com", "--credits", "1", "--note", "n", "--transaction", lost.String()), 2, "no registered account")
	b.expect(ezcv("refund", "--transaction", lost.String(), "--note", "n"), 0, "Took back 0 of the 30 credits")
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
	}
}

func TestCredits_Report(t *testing.T) {
	b := newBooks(t)
	b.expect(ezcv("report", "--month", "2026-12"), 0,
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

	b.expect(ezcv("report", "--month", "2026-12"), 0,
		"received:                  84,000 VND (2 transfers)",
		"refunded:                  99,000 VND (1 transfer)",
		"possible repeats:          7,000 VND (1 transfer), not in received",
		"credits sold:              110",
		"credits used:              3 (free 1, paid 2)",
		"credits returned:          1",
		"AI cost:                   0.0125 USD",
		"average per spent credit:  0.004000 USD")
	b.expect(ezcv("report"), 0, "month:")
	b.expect(ezcv("report", "--month", "2026-13"), 2, "YYYY-MM")
}
