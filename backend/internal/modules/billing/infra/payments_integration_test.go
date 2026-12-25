//go:build integration

package infra_test

import (
	"context"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"sync/atomic"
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
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// owner counts the mails; a test may read it while others are sent.
type owner struct{ attention, budget atomic.Int64 }

func (*owner) Enabled() bool { return true }

func (o *owner) SendAttention(context.Context, domain.Attention) error {
	o.attention.Add(1)
	return nil
}

func (o *owner) SendBudgetAlert(context.Context, domain.BudgetAlert) error {
	o.budget.Add(1)
	return nil
}

// listed is what the payment service's API would answer.
type listed []domain.Transfer

func (l *listed) Since(context.Context, time.Time) ([]domain.Transfer, error) { return *l, nil }

func (s stack) order(user uuid.UUID, pack string) app.OrderView {
	s.t.Helper()
	o, _, err := s.CreateOrder(s.t.Context(), user, pack)
	if err != nil {
		s.t.Fatalf("CreateOrder: %v", err)
	}
	return o
}

func transferOf(source domain.TransferSource, id string, amount int64, content, reference string) domain.Transfer {
	return domain.Transfer{
		Provider: "sepay", ID: id, Source: source, Account: "0123456789", Incoming: true, AmountVND: amount,
		Content: content, Reference: reference, OccurredAt: time.Now(),
	}
}

func (s stack) paid(user uuid.UUID) int64 {
	s.t.Helper()
	return s.number(`SELECT paid_balance FROM credit_accounts WHERE user_id = $1`, user)
}

func noErrors(t *testing.T, all []error) {
	t.Helper()
	for i, err := range all {
		if err != nil {
			t.Fatalf("call %d: %v", i, err)
		}
	}
}

func TestTransfer_TenReportsAtOnceCreditOnce(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	for name, reference := range map[string]string{"with a reference": "FT1", "without": ""} {
		id := s.user(0)
		o := s.order(id, "small")
		noErrors(t, together(10, func(int) error {
			return s.HandleTransfer(context.Background(), transferOf(domain.SourceWebhook, "1"+reference, 25_000, o.Code, reference))
		}))
		if n := s.paid(id); n != 30 {
			t.Fatalf("%s: balance = %d", name, n)
		}
	}
	s.booksAgree()
}

// One transfer by both ways at the same moment, under one id or two.
func TestTransfer_WebhookAndReconciliationAtOnce(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	for round := range 30 {
		id := s.user(0)
		o := s.order(id, "small")
		number := strconv.Itoa(1000 + round)
		apiID := number
		if round%2 == 0 {
			apiID = "9" + number
		}
		reference := "FT" + number
		*s.api = listed{transferOf(domain.SourceAPI, apiID, 25_000, o.Code, reference)}
		noErrors(t, together(6, func(i int) error {
			if i%2 == 0 {
				_, err := s.Reconcile(context.Background(), time.Now())
				return err
			}
			return s.HandleTransfer(context.Background(), transferOf(domain.SourceWebhook, number, 25_000, "CT "+o.Code, reference))
		}))
		if n := s.paid(id); n != 30 {
			t.Fatalf("round %d: balance = %d", round, n)
		}
	}
	s.booksAgree()
}

func TestTransfer_WebhookAndReconciliationInBothOrders(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	for name, webhookFirst := range map[string]bool{"webhook first": true, "reconciliation first": false} {
		id := s.user(0)
		o := s.order(id, "small")
		reference := "FT-" + name
		fromAPI := transferOf(domain.SourceAPI, "90"+strconv.Itoa(len(name)), 25_000, o.Code, reference)
		*s.api = listed{fromAPI}
		viaWebhook := func() error {
			return s.HandleTransfer(t.Context(), transferOf(domain.SourceWebhook, strconv.Itoa(len(name)), 25_000, o.Code, reference))
		}
		reconcile := func() (int, error) { return s.Reconcile(t.Context(), time.Now()) }
		want := 1
		if webhookFirst {
			want = 0
			noErrors(t, []error{viaWebhook()})
		}
		if n, err := reconcile(); err != nil || n != want {
			t.Fatalf("%s: Reconcile = %d, %v", name, n, err)
		}
		noErrors(t, []error{viaWebhook(), viaWebhook()})
		if n := s.paid(id); n != 30 {
			t.Fatalf("%s: balance = %d", name, n)
		}
	}
	s.booksAgree()
}

// Whoever loses a real payment loses a customer, and whoever counts one twice
// loses money. Each case: some reports, the credits they give together, and how
// many wait for the owner.
func TestTransfer_SameOrNot(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	next := 0
	const web, api = domain.SourceWebhook, domain.SourceAPI
	for name, tc := range map[string]struct {
		// a and b are orders of two people; id makes an id of its own.
		reports            func(id func(int) string, a, b string) []domain.Transfer
		credits, attention int64
	}{
		"a short reference for two payments, all reported by both": {func(id func(int) string, a, _ string) []domain.Transfer {
			return []domain.Transfer{
				transferOf(web, id(1), 25_000, a, "01"), transferOf(web, id(2), 25_000, a, "01"),
				transferOf(api, id(3), 25_000, a, "01"), transferOf(api, id(4), 25_000, a, "01"),
			}
		}, 60, 0},
		"a short reference for payments of two people": {func(id func(int) string, a, b string) []domain.Transfer {
			return []domain.Transfer{transferOf(web, id(1), 25_000, a, "01"), transferOf(api, id(2), 25_000, b, "01")}
		}, 60, 0},
		"one row for two of the other source": {func(id func(int) string, a, _ string) []domain.Transfer {
			return []domain.Transfer{transferOf(web, id(1), 25_000, a, "01"), transferOf(api, id(2), 25_000, a, "01"), transferOf(api, id(3), 25_000, a, "01")}
		}, 60, 0},
		"one id for different transfers of the two sources": {func(id func(int) string, a, b string) []domain.Transfer {
			return []domain.Transfer{transferOf(web, id(1), 25_000, a, "R1"), transferOf(api, id(1), 25_000, b, "R2")}
		}, 60, 0},
		"one id for different transfers of one source": {func(id func(int) string, a, b string) []domain.Transfer {
			return []domain.Transfer{transferOf(web, id(1), 25_000, a, "R1"), transferOf(web, id(1), 25_000, b, "R2")}
		}, 30, 1},
		"a reference used again months later by a stranger": {func(id func(int) string, a, b string) []domain.Transfer {
			old := transferOf(web, id(1), 25_000, "khong co ma", "01")
			old.OccurredAt = old.OccurredAt.AddDate(0, -3, 0)
			return []domain.Transfer{old, transferOf(api, id(2), 25_000, b, "01")}
		}, 30, 1},
		"the same reference and order at another time": {func(id func(int) string, a, _ string) []domain.Transfer {
			later := transferOf(api, id(2), 25_000, a, "01")
			later.OccurredAt = later.OccurredAt.Add(time.Hour)
			return []domain.Transfer{transferOf(web, id(1), 25_000, a, "01"), later}
		}, 30, 1},
		"one id, no reference on both sides": {func(id func(int) string, a, _ string) []domain.Transfer {
			return []domain.Transfer{transferOf(web, id(1), 25_000, a, ""), transferOf(api, id(1), 25_000, a, " ")}
		}, 30, 0},
		"one id, no reference on one side": {func(id func(int) string, a, _ string) []domain.Transfer {
			return []domain.Transfer{transferOf(web, id(1), 25_000, a, "R1"), transferOf(api, id(1), 25_000, a, "")}
		}, 30, 0},
		"one id, two references": {func(id func(int) string, a, _ string) []domain.Transfer {
			return []domain.Transfer{transferOf(web, id(1), 25_000, a, "R1"), transferOf(api, id(1), 25_000, a, "R2")}
		}, 30, 1},
		"one id, no order and no reference": {func(id func(int) string, _, _ string) []domain.Transfer {
			return []domain.Transfer{transferOf(web, id(1), 25_000, "khong co ma", ""), transferOf(api, id(1), 25_000, "khong co ma", "")}
		}, 0, 1},
		"one id, no reference, another time": {func(id func(int) string, a, _ string) []domain.Transfer {
			later := transferOf(api, id(1), 25_000, a, "")
			later.OccurredAt = later.OccurredAt.Add(time.Hour)
			return []domain.Transfer{transferOf(web, id(1), 25_000, a, ""), later}
		}, 30, 1},
		"two ids, no reference on both sides": {func(id func(int) string, a, _ string) []domain.Transfer {
			return []domain.Transfer{transferOf(web, id(1), 25_000, a, ""), transferOf(api, id(2), 25_000, a, "")}
		}, 30, 1},
		"two ids, no reference on one side": {func(id func(int) string, a, _ string) []domain.Transfer {
			return []domain.Transfer{transferOf(web, id(1), 25_000, a, "R1"), transferOf(api, id(2), 25_000, a, "")}
		}, 30, 1},
		"nothing but order, amount and time in common": {func(id func(int) string, a, _ string) []domain.Transfer {
			return []domain.Transfer{transferOf(web, id(1), 25_000, a, "R1"), transferOf(api, id(2), 25_000, a, "R2")}
		}, 30, 1},
		"two references and two reports of the webhook": {func(id func(int) string, a, _ string) []domain.Transfer {
			return []domain.Transfer{transferOf(web, id(1), 25_000, a, "R1"), transferOf(web, id(2), 25_000, a, "R2")}
		}, 60, 0},
		"no reference and two reports of the webhook": {func(id func(int) string, a, _ string) []domain.Transfer {
			return []domain.Transfer{transferOf(web, id(1), 25_000, a, ""), transferOf(web, id(2), 25_000, a, "")}
		}, 60, 0},
	} {
		for _, how := range []string{"in order", "the other way round", "at once"} {
			for range map[bool]int{true: 10, false: 1}[how == "at once"] {
				next += 10
				a, b := s.order(s.user(0), "small"), s.order(s.user(0), "small")
				reports := tc.reports(func(n int) string { return strconv.Itoa(next + n) }, a.Code, b.Code)
				if how == "the other way round" {
					slices.Reverse(reports)
				}
				const sumPaid, countWaiting = `SELECT COALESCE(sum(paid_balance), 0) FROM credit_accounts`, `SELECT count(*) FROM bank_transactions WHERE state = 'attention'`
				creditsBefore, waitingBefore := s.number(sumPaid), s.number(countWaiting)
				if how == "at once" {
					noErrors(t, together(2*len(reports), func(i int) error { return s.HandleTransfer(context.Background(), reports[i%len(reports)]) }))
				}
				for range 2 {
					for _, r := range reports {
						noErrors(t, []error{s.HandleTransfer(t.Context(), r)})
					}
				}
				gave, waits := s.number(sumPaid)-creditsBefore, s.number(countWaiting)-waitingBefore
				if gave != tc.credits || waits != tc.attention {
					t.Errorf("%s, %s: %d credits and %d waiting, want %d and %d", name, how, gave, waits, tc.credits, tc.attention)
				}
			}
		}
	}
	s.booksAgree()
}

// What the webhook told of comes back in the list for three days. However the
// two differ in their references, that changes nothing and mails nobody.
func TestReconcile_AgainAndAgain(t *testing.T) {
	const web, api = domain.SourceWebhook, domain.SourceAPI
	for name, tc := range map[string]struct {
		webReference, apiReference string
		payments                   int
		noOrder                    bool
	}{
		"both have a reference":             {"R", "R", 1, false},
		"no references":                     {"", "", 1, false},
		"only the webhook has a reference":  {"R", "", 1, false},
		"only the list has a reference":     {"", "R", 1, false},
		"two payments without references":   {"", "", 2, false},
		"two payments, one short reference": {"01", "01", 2, false},
		"no order and no references":        {"", "", 1, true},
	} {
		for _, listFirst := range []bool{false, true} {
			// A database each, closed at once: Postgres has only so many connections.
			t.Run(fmt.Sprintf("%s, list first %v", name, listFirst), func(t *testing.T) {
				s := newStack(t, pgtest.New(t))
				id := s.user(0)
				content := s.order(id, "small").Code
				wantPaid, wantMails := int64(30*tc.payments), int64(0)
				if tc.noOrder {
					content, wantPaid, wantMails = "khong co ma", 0, 1
				}
				var reports []domain.Transfer
				*s.api = nil
				for i := range tc.payments {
					fromWeb := transferOf(web, strconv.Itoa(i+1), 25_000, content, tc.webReference)
					fromWeb.OccurredAt = fromWeb.OccurredAt.Add(time.Duration(i) * 5 * time.Second)
					fromAPI := fromWeb
					fromAPI.Source, fromAPI.Reference = api, tc.apiReference
					reports = append(reports, fromWeb)
					// SePay lists the newest first.
					*s.api = append(listed{fromAPI}, *s.api...)
				}
				reconcile := func(want int) {
					t.Helper()
					if n, err := s.Reconcile(t.Context(), time.Now()); err != nil || n != want {
						t.Fatalf("Reconcile = %d, %v, want %d", n, err, want)
					}
					if _, err := s.NotifyAttention(t.Context()); err != nil {
						t.Fatal(err)
					}
				}
				if listFirst {
					reconcile(tc.payments)
				}
				for range 3 {
					for _, r := range reports {
						noErrors(t, []error{s.HandleTransfer(t.Context(), r)})
					}
					reconcile(0)
				}
				rows, paid := s.number(`SELECT count(*) FROM bank_transactions`), s.number(`SELECT COALESCE(sum(paid_balance), 0) FROM credit_accounts`)
				if rows != int64(tc.payments) || paid != wantPaid || s.mailbox.attention.Load() != wantMails {
					t.Errorf("%d rows, %d credits, %d mails; want %d, %d, %d",
						rows, paid, s.mailbox.attention.Load(), tc.payments, wantPaid, wantMails)
				}
				s.booksAgree()
			})
		}
	}
}

func TestTransfer_UnreadableIsStoredOnce(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	id := s.user(0)
	o := s.order(id, "small")
	broken := domain.Transfer{
		Provider: "sepay", ID: domain.MadeUpID("abc"), Source: domain.SourceWebhook, Incoming: true, Content: o.Code,
		Reference: strings.Repeat("é", 5_000), Unreadable: "id, transferAmount",
	}
	noErrors(t, together(6, func(int) error { return s.HandleTransfer(context.Background(), broken) }))
	if n := s.number(`SELECT count(*) FROM bank_transactions WHERE attention_reason = 'unreadable' AND order_id = $1 AND amount_vnd = 0`, o.ID); n != 1 || s.mailbox.attention.Load() != 1 {
		t.Fatalf("%d rows, %d mails", n, s.mailbox.attention.Load())
	}
	// The list may tell the same payment properly. The owner decides.
	*s.api = listed{transferOf(domain.SourceAPI, "5", 25_000, o.Code, "R5")}
	if n, err := s.Reconcile(t.Context(), time.Now()); err != nil || n != 1 {
		t.Fatalf("Reconcile = %d, %v", n, err)
	}
	if n := s.number(`SELECT count(*) FROM bank_transactions WHERE state = 'attention'`); s.paid(id) != 30*(2-n) {
		t.Fatalf("balance %d with %d waiting", s.paid(id), n)
	}
}

func TestTransfer_WhatIsStored(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	id := s.user(0)
	o := s.order(id, "small")
	handle := func(tr domain.Transfer) {
		t.Helper()
		noErrors(t, []error{s.HandleTransfer(t.Context(), tr)})
	}
	stored := func(tx string) (row struct {
		State, Reason, Content string
		Credits                int
		Order                  *uuid.UUID
		Notified               bool
	}) {
		t.Helper()
		if err := s.pool.QueryRow(t.Context(), `SELECT state, COALESCE(attention_reason, ''), content, credits_granted, order_id, attention_notified_at IS NOT NULL
			FROM bank_transactions WHERE provider = 'sepay' AND provider_tx_id = $1`, tx).Scan(&row.State, &row.Reason, &row.Content, &row.Credits, &row.Order, &row.Notified); err != nil {
			t.Fatalf("transfer %s: %v", tx, err)
		}
		return row
	}
	handle(transferOf(domain.SourceWebhook, "1", 10_000, o.Code+"\x00 é", "R1"))
	if r := stored("1"); r.State != "attention" || r.Reason != "short" || r.Credits != 0 || r.Order == nil || *r.Order != o.ID || !r.Notified || r.Content != o.Code+" é" {
		t.Errorf("short = %+v", r)
	}
	handle(transferOf(domain.SourceWebhook, "2", 25_000, o.Code, "R2"))
	if r := stored("2"); r.State != "credited" || r.Reason != "" || r.Credits != 30 || r.Notified {
		t.Errorf("exact = %+v", r)
	}
	handle(transferOf(domain.SourceWebhook, "3", 26_000, o.Code, "R3"))
	if r := stored("3"); r.State != "attention" || r.Reason != "excess" || r.Credits != 30 {
		t.Errorf("excess = %+v", r)
	}
	view, err := s.Order(t.Context(), id, o.ID)
	if err != nil || view.State != domain.OrderPaid || view.ReceivedVND != 61_000 || view.CreditsGranted != 60 || view.PaidAt == nil {
		t.Errorf("order = %+v, %v", view, err)
	}
	if _, err := s.Order(t.Context(), s.user(0), o.ID); !errs.IsKind(err, errs.KindNotFound) {
		t.Errorf("read by somebody else: %v", err)
	}
	if n := s.number(`SELECT count(*) FROM credit_entries e JOIN bank_transactions t ON t.id = e.transaction_id WHERE e.order_id = $1 AND e.reason = 'purchase'`, o.ID); n != 2 {
		t.Errorf("%d entries", n)
	}

	s.exec(`DELETE FROM users WHERE id = $1`, id)
	handle(transferOf(domain.SourceWebhook, "4", 25_000, o.Code, "R4"))
	if r := stored("4"); r.State != "attention" || r.Reason != "account_deleted" || r.Credits != 0 || *r.Order != o.ID {
		t.Errorf("deleted = %+v", r)
	}
	if n := s.mailbox.attention.Load(); n != 3 {
		t.Errorf("%d mails, want 3", n)
	}
	s.exec(`UPDATE bank_transactions SET attention_notified_at = NULL WHERE provider_tx_id IN ('1', '2', '4')`)
	if n, err := s.NotifyAttention(t.Context()); err != nil || n != 2 {
		t.Errorf("NotifyAttention = %d, %v", n, err)
	}
	s.booksAgree()
}

// A deletion while money comes in never deadlocks: the credits go with the
// account, or the owner hears about the transfer.
func TestTransfer_AccountDeletedInParallel(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	for round := range 25 {
		id := s.user(1)
		o := s.order(id, "small")
		noErrors(t, together(6, func(i int) error {
			ctx := context.Background()
			switch i {
			case 0:
				return s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
					db := postgres.Executor(txCtx, s.pool)
					if _, err := db.Exec(txCtx, `SELECT 1 FROM users WHERE id = $1 FOR UPDATE`, id); err != nil {
						return err
					}
					_, err := db.Exec(txCtx, `DELETE FROM users WHERE id = $1`, id)
					return err
				})
			case 1:
				_, _, err := s.CreateOrder(ctx, id, "medium")
				if errs.IsKind(err, errs.KindNotFound) {
					return nil
				}
				return err
			default:
				tx := strconv.Itoa(round*10 + i%2)
				return s.HandleTransfer(ctx, transferOf(domain.SourceWebhook, tx, 25_000, o.Code, "FT"+tx))
			}
		}))
	}
	if n := s.number(`SELECT count(*) FROM bank_transactions`); n != 50 {
		t.Errorf("%d transfers stored, want 50", n)
	}
	if n := s.number(`SELECT count(*) FROM bank_transactions WHERE (state = 'credited') <> (credits_granted = 30) OR (state = 'attention') <> (attention_reason = 'account_deleted')`); n != 0 {
		t.Errorf("%d transfers in a wrong state", n)
	}
	s.booksAgree()
}

// The page of an order says which of its money was paid back, also when only one
// of two transfers was.
func TestOrder_Refunded(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	admin := app.NewAdmin(app.AdminDeps{
		UoW: s.tx, Accounts: s.emails, Credits: s.credits,
		Orders: infra.NewPostgresOrderRepo(s.pool), Books: infra.NewPostgresAdminRepo(s.pool),
	})
	id, friend := s.user(0), s.user(0)
	o := s.order(id, "small")
	pay := func(tx string, amount int64) uuid.UUID {
		t.Helper()
		if err := s.HandleTransfer(t.Context(), transferOf(domain.SourceWebhook, tx, amount, o.Code, "FT"+tx)); err != nil {
			t.Fatal(err)
		}
		var row uuid.UUID
		if err := s.pool.QueryRow(t.Context(), `SELECT id FROM bank_transactions WHERE provider_tx_id = $1`, tx).Scan(&row); err != nil {
			t.Fatal(err)
		}
		return row
	}
	expect := func(when string, received, refunded int64, granted, taken int) {
		t.Helper()
		v, err := s.Order(t.Context(), id, o.ID)
		if err != nil || v.State != domain.OrderPaid || v.ReceivedVND != received || v.RefundedVND != refunded ||
			v.CreditsGranted != granted || v.CreditsRefunded != taken {
			t.Fatalf("%s: %+v, %v", when, v, err)
		}
	}
	refund := func(row uuid.UUID) {
		t.Helper()
		if _, err := admin.Refund(t.Context(), row, "n"); err != nil {
			t.Fatal(err)
		}
	}

	first, second := pay("1", 25_000), pay("2", 25_000)
	expect("paid twice", 50_000, 0, 60, 0)
	refund(second)
	expect("one paid back", 25_000, 25_000, 60, 30)

	// The friend got some of this transfer: that is not the buyer's.
	if err := s.tx.WithinTransaction(t.Context(), func(ctx context.Context) error {
		if _, err := s.credits.LockAccount(ctx, friend); err != nil {
			return err
		}
		return s.credits.AddEntry(ctx, domain.Entry{UserID: friend, Kind: domain.KindPaid, Delta: 5, Reason: domain.ReasonGrant, TransactionID: &first, At: time.Now()})
	}); err != nil {
		t.Fatal(err)
	}
	refund(first)
	expect("both paid back", 0, 50_000, 60, 60)
	s.booksAgree()

	// The code of an order is its buyer's only.
	for who, want := range map[uuid.UUID]string{id: o.Code, friend: ""} {
		page, err := s.History(t.Context(), who, 0)
		if err != nil || page.Items[0].Reason != domain.ReasonRefund || page.Items[0].OrderCode != want {
			t.Fatalf("history = %+v, %v; want the code %q", page, err, want)
		}
	}
}

func TestOrders_AtOnce(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	id := s.user(0)
	press := func() {
		t.Helper()
		noErrors(t, together(8, func(int) error {
			_, _, err := s.CreateOrder(context.Background(), id, "small")
			return err
		}))
	}
	press()
	if n := s.number(`SELECT count(*) FROM credit_orders`); n != 1 {
		t.Fatalf("%d orders after a double click", n)
	}
	// 19 today: of eight new ones at once a single one fits.
	s.exec(`UPDATE credit_orders SET created_at = now() - interval '31 minutes'`)
	s.exec(`INSERT INTO credit_orders (id, user_id, code, pack, price_vnd, credits, created_at)
		SELECT gen_random_uuid(), $1, 'X' || n, 'large', 99000, 150, now() FROM generate_series(1, 19) n`, id)
	s.exec(`DELETE FROM credit_orders WHERE pack = 'small'`)
	packs := []string{"small", "medium"}
	won := 0
	for _, err := range together(8, func(i int) error {
		_, _, err := s.CreateOrder(context.Background(), id, packs[i%2])
		return err
	}) {
		switch {
		case err == nil:
			won++
		case code(err) != domain.CodeTooManyOrders:
			t.Errorf("CreateOrder = %v", err)
		}
	}
	// The others for the same pack get that one order.
	if n := s.number(`SELECT count(*) FROM credit_orders`); n != 20 || won == 0 {
		t.Fatalf("%d orders, %d calls succeeded", n, won)
	}
}

func TestBudgetAlert_Stored(t *testing.T) {
	s := newStack(t, pgtest.New(t))
	now := time.Now()
	alert := func(want int64) {
		t.Helper()
		if err := s.AlertBudget(t.Context(), now); err != nil {
			t.Fatal(err)
		}
		if n := s.mailbox.budget.Load(); n != want {
			t.Fatalf("%d mails, want %d", n, want)
		}
	}
	alert(0) // no row for the month yet
	s.exec(`INSERT INTO ai_budget_months (month, total_micros) VALUES ($1, 41000000)`, domain.MonthOf(now))
	alert(1)
	alert(1)
	if n := s.number(`SELECT alerted_percent FROM ai_budget_months`); n != 80 {
		t.Fatalf("alerted_percent = %d", n)
	}
	s.exec(`UPDATE ai_budget_months SET total_micros = 50000000`)
	alert(2)
	raised := newStack(t, s.pool, func(set *app.Settings) { set.Budget.Total = 60_000_000 })
	for range 2 {
		if err := raised.AlertBudget(t.Context(), now); err != nil {
			t.Fatal(err)
		}
	}
	if n := raised.mailbox.budget.Load(); n != 1 {
		t.Fatalf("%d mails after the limit was raised, want 1", n)
	}
	if n := s.number(`SELECT alerted_percent + alerted_limit_micros FROM ai_budget_months`); n != 60_000_080 {
		t.Fatalf("alerted = %d", n)
	}
	if shop, err := s.Shop(t.Context()); err != nil || shop.Selling || shop.ResumesAt == nil {
		t.Fatalf("Shop = %+v, %v", shop, err)
	}
}

func TestPayments_SimpleProtocol(t *testing.T) {
	cfg := pgtest.New(t).Config()
	cfg.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol
	pool, err := pgxpool.NewWithConfig(t.Context(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	s := newStack(t, pool)
	id := s.user(0)
	o := s.order(id, "small")
	*s.api = listed{transferOf(domain.SourceAPI, "2", 9_000, "x' OR 1=1 --", "R2")}
	noErrors(t, []error{s.HandleTransfer(t.Context(), transferOf(domain.SourceWebhook, "1", 25_000, o.Code, "R1"))})
	if n, err := s.Reconcile(t.Context(), time.Now()); err != nil || n != 1 {
		t.Fatalf("Reconcile = %d, %v", n, err)
	}
	if n, err := s.NotifyAttention(t.Context()); err != nil || n != 1 {
		t.Fatalf("NotifyAttention = %d, %v", n, err)
	}
	if v, err := s.Order(t.Context(), id, o.ID); err != nil || v.State != domain.OrderPaid || s.paid(id) != 30 {
		t.Fatalf("order = %+v, %v", v, err)
	}
	s.exec(`INSERT INTO ai_budget_months (month, total_micros) VALUES ($1, 25000000)`, domain.MonthOf(time.Now()).Format("2006-01-02"))
	if err := s.AlertBudget(t.Context(), time.Now()); err != nil {
		t.Fatal(err)
	}
}
