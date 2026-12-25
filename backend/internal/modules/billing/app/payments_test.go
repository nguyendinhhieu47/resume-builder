package app

import (
	"context"
	"errors"
	"slices"
	"strconv"
	"strings"
	"testing"
	"testing/synctest"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
)

// transfer is one the webhook reports about our account now.
func (b *bench) transfer(id string, amount int64, content string) domain.Transfer {
	return domain.Transfer{
		Provider: "sepay", ID: id, Source: domain.SourceWebhook, Account: "0123456789", Incoming: true,
		AmountVND: amount, Content: content, Reference: "FT" + id, OccurredAt: b.clock,
	}
}

func (b *bench) receive(t domain.Transfer) {
	b.t.Helper()
	if err := b.HandleTransfer(b.t.Context(), t); err != nil {
		b.t.Fatalf("HandleTransfer: %v", err)
	}
}

func (b *bench) paid(id uuid.UUID) int { return b.store.accounts[id].Balance.Paid }

// lastTransfer checks what became of the newest transfer.
func (b *bench) lastTransfer(count int, state domain.TransactionState, v domain.Verdict) memTransfer {
	b.t.Helper()
	if len(b.store.transfers) != count {
		b.t.Fatalf("%d transfers stored, want %d", len(b.store.transfers), count)
	}
	got := b.store.transfers[count-1]
	if got.State() != state || got.Verdict != v {
		b.t.Fatalf("transfer = %s %+v, want %s %+v", got.State(), got.Verdict, state, v)
	}
	return got
}

func TestTransfer_ExactPriceCreditsThePack(t *testing.T) {
	b := newBench(t)
	id := b.person(1, 2)
	o := b.buy(id, "small")
	b.receive(b.transfer("7", 25_000, "CT DEN "+o.Code+" chuyen tien"))
	got := b.lastTransfer(1, domain.TransactionCredited, domain.Verdict{Credits: 30})
	if b.paid(id) != 32 || b.store.accounts[id].Balance.Free != 1 {
		t.Fatalf("balance = %+v", b.store.accounts[id].Balance)
	}
	e := b.store.entries[len(b.store.entries)-1]
	if e.Reason != domain.ReasonPurchase || e.Delta != 30 || e.Kind != domain.KindPaid || *e.OrderID != o.ID || *e.TransactionID != got.ID {
		t.Fatalf("entry = %+v", e)
	}
	if v := b.order(id, o.ID); v.State != domain.OrderPaid || v.ReceivedVND != 25_000 || v.MissingVND != 0 || v.CreditsGranted != 30 {
		t.Fatalf("order = %+v", v)
	}
	if len(b.owner.attention) != 0 {
		t.Fatal("the owner needs no mail about it")
	}
}

func TestTransfer_ExcessIsCreditedAndListed(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "small")
	b.receive(b.transfer("7", 60_000, o.Code))
	b.lastTransfer(1, domain.TransactionAttention, domain.Verdict{Credits: 30, Reason: domain.AttentionExcess})
	if v := b.order(id, o.ID); b.paid(id) != 30 || v.State != domain.OrderPaid || v.ReceivedVND != 60_000 {
		t.Fatalf("balance %d, order %+v", b.paid(id), v)
	}
	if len(b.owner.attention) != 1 || b.owner.attention[0].Reason != domain.AttentionExcess {
		t.Fatalf("mail = %+v", b.owner.attention)
	}
}

func TestTransfer_LateIsStillCredited(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "medium")
	b.clock = b.clock.Add(29 * 24 * time.Hour)
	if v := b.order(id, o.ID); v.State != domain.OrderExpired {
		t.Fatalf("order = %+v", v)
	}
	b.receive(b.transfer("7", 59_000, o.Code))
	b.lastTransfer(1, domain.TransactionCredited, domain.Verdict{Credits: 80})
	if v := b.order(id, o.ID); b.paid(id) != 80 || v.State != domain.OrderPaid {
		t.Fatalf("balance %d, order %+v", b.paid(id), v)
	}
}

func TestTransfer_SecondForTheSameOrderIsCreditedAgain(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "small")
	b.receive(b.transfer("7", 25_000, o.Code))
	first := *b.store.orders[o.ID].PaidAt
	b.clock = b.clock.Add(time.Hour)
	b.receive(b.transfer("8", 25_000, o.Code))
	b.lastTransfer(2, domain.TransactionCredited, domain.Verdict{Credits: 30})
	if v := b.order(id, o.ID); b.paid(id) != 60 || v.CreditsGranted != 60 || !v.PaidAt.Equal(first) {
		t.Fatalf("balance %d, order %+v", b.paid(id), v)
	}
}

func TestTransfer_TooLittleIsNotAddedUp(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "small")
	b.receive(b.transfer("7", 10_000, o.Code))
	if v := b.order(id, o.ID); v.State != domain.OrderShort || v.ReceivedVND != 10_000 || v.MissingVND != 15_000 {
		t.Fatalf("order = %+v", v)
	}
	b.receive(b.transfer("8", 15_000, o.Code))
	b.lastTransfer(2, domain.TransactionAttention, domain.Verdict{Reason: domain.AttentionShort})
	if v := b.order(id, o.ID); b.paid(id) != 0 || v.State != domain.OrderShort || v.ReceivedVND != 25_000 || v.MissingVND != 0 || v.PaidAt != nil {
		t.Fatalf("balance %d, order %+v", b.paid(id), v)
	}
	if len(b.owner.attention) != 2 {
		t.Fatalf("%d mails, want one each", len(b.owner.attention))
	}
	// The whole price after all.
	b.receive(b.transfer("9", 25_000, o.Code))
	if v := b.order(id, o.ID); b.paid(id) != 30 || v.State != domain.OrderPaid {
		t.Fatalf("balance %d, order %+v", b.paid(id), v)
	}
}

func TestTransfer_WithoutAKnownCode(t *testing.T) {
	b := newBench(t)
	b.buy(b.person(0, 0), "small")
	for i, content := range []string{"chuyen tien", "", "EZCVAAAABBBB"} {
		b.receive(b.transfer(string(rune('1'+i)), 25_000, content))
		if got := b.lastTransfer(i+1, domain.TransactionAttention, domain.Verdict{Reason: domain.AttentionNoOrder}); got.OrderID != nil {
			t.Fatalf("%q: order %v", content, got.OrderID)
		}
	}
	if m := b.owner.attention; len(m) != 3 || m[0].OrderCode != "" || m[0].ProviderID != "1" || m[0].AmountVND != 25_000 {
		t.Fatalf("mails = %+v", m)
	}
}

func TestTransfer_TheKnownCodeOfTwoWins(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "small")
	b.receive(b.transfer("7", 25_000, "EZCVAAAABBBB "+o.Code))
	b.lastTransfer(1, domain.TransactionCredited, domain.Verdict{Credits: 30})
	// Both known: the first one in the text.
	other := b.person(0, 0)
	second := b.buy(other, "small")
	b.receive(b.transfer("8", 25_000, second.Code+" "+o.Code))
	if b.paid(id) != 30 || b.paid(other) != 30 {
		t.Fatalf("balances %d and %d", b.paid(id), b.paid(other))
	}
}

func TestTransfer_OrderOlderThanThirtyDays(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "small")
	sent := b.transfer("7", 25_000, o.Code)
	sent.OccurredAt = o.CreatedAt.Add(30*24*time.Hour + time.Minute)
	b.receive(sent)
	b.lastTransfer(1, domain.TransactionAttention, domain.Verdict{Reason: domain.AttentionOldOrder})
	if b.paid(id) != 0 || b.store.orders[o.ID].PaidAt != nil {
		t.Fatal("credited")
	}
	// In time, but reported late.
	intime := b.transfer("8", 25_000, o.Code)
	intime.OccurredAt = o.CreatedAt.Add(30 * 24 * time.Hour)
	b.clock = b.clock.Add(33 * 24 * time.Hour)
	b.receive(intime)
	if b.paid(id) != 30 {
		t.Fatal("not credited")
	}
}

func TestTransfer_AccountDeleted(t *testing.T) {
	b := newBench(t)
	want := domain.Verdict{Reason: domain.AttentionAccountDeleted}
	gone := b.person(0, 0)
	o := b.buy(gone, "small")
	orphan := b.store.orders[o.ID]
	orphan.UserID = nil
	b.store.orders[o.ID] = orphan
	b.receive(b.transfer("7", 25_000, o.Code))
	if got := b.lastTransfer(1, domain.TransactionAttention, want); got.OrderID == nil || *got.OrderID != o.ID {
		t.Fatalf("order = %v", got.OrderID)
	}

	// Deleted between reading the order and locking the account.
	racing := b.person(0, 0)
	o = b.buy(racing, "small")
	b.store.deleted[racing] = true
	entries := len(b.store.entries)
	b.receive(b.transfer("8", 25_000, o.Code))
	b.lastTransfer(2, domain.TransactionAttention, want)
	if len(b.store.entries) != entries || b.store.orders[o.ID].PaidAt != nil {
		t.Fatal("credited a deleted account")
	}
}

func TestTransfer_NotOurs(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "small")
	out, elsewhere := b.transfer("1", 25_000, o.Code), b.transfer("2", 25_000, "EZCVAAAABBBB")
	out.Incoming = false
	elsewhere.Account = "999"
	for _, tr := range []domain.Transfer{out, elsewhere, b.transfer("3", 0, o.Code)} {
		b.receive(tr)
	}
	if len(b.store.transfers) != 0 || b.paid(id) != 0 || len(b.owner.attention) != 0 {
		t.Fatalf("stored %+v", b.store.transfers)
	}

	// The buyer picked the wrong one of the owner's accounts.
	elsewhere.Content = o.Code
	for range 2 {
		b.receive(elsewhere)
		got := b.lastTransfer(1, domain.TransactionAttention, domain.Verdict{Reason: domain.AttentionOtherAccount})
		if got.Account != "999" || got.OrderID == nil || *got.OrderID != o.ID {
			t.Fatalf("transfer = %+v", got)
		}
	}
	if len(b.owner.attention) != 1 || b.owner.attention[0].OrderCode != o.Code || b.paid(id) != 0 {
		t.Fatalf("mails = %+v, balance %d", b.owner.attention, b.paid(id))
	}

	virtual := b.transfer("4", 25_000, o.Code)
	virtual.Account, virtual.SubAccount = "999", "0123456789"
	b.receive(virtual)
	if got := b.lastTransfer(2, domain.TransactionCredited, domain.Verdict{Credits: 30}); got.Account != "0123456789" {
		t.Fatalf("account = %q", got.Account)
	}
}

func TestTransfer_Unreadable(t *testing.T) {
	logs := captureLogs(t)
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "small")
	attention := domain.Verdict{Reason: domain.AttentionUnreadable}

	noAmount := b.transfer("7", 0, o.Code)
	noAmount.Unreadable, noAmount.OccurredAt = "transferAmount, transactionDate", time.Time{}
	nothing := domain.Transfer{Provider: "sepay", ID: domain.MadeUpID("abc"), Source: domain.SourceWebhook, Incoming: true, Unreadable: "everything"}
	for i, tr := range []domain.Transfer{noAmount, nothing} {
		b.receive(tr)
		b.receive(tr)
		if got := b.lastTransfer(i+1, domain.TransactionAttention, attention); got.Account != "0123456789" || !got.OccurredAt.Equal(b.clock) {
			t.Fatalf("transfer = %+v", got)
		}
	}
	if b.paid(id) != 0 || len(b.owner.attention) != 2 || b.owner.attention[0].ProviderID != "7" || b.owner.attention[0].OrderCode != o.Code {
		t.Fatalf("balance %d, mails %+v", b.paid(id), b.owner.attention)
	}
	if got := logs.String(); !containsAll(got, "level=ERROR", "transferAmount") || strings.Contains(got, o.Code) {
		t.Fatalf("logs = %s", got)
	}

	// Another account and no order: nothing to look at. Outgoing: neither.
	elsewhere, out := noAmount, noAmount
	elsewhere.ID, elsewhere.Account, elsewhere.Content = "8", "999", "?"
	out.ID, out.Incoming = "9", false
	b.receive(elsewhere)
	b.receive(out)
	b.lastTransfer(2, domain.TransactionAttention, attention)

	// Not stored is an error, so that it is sent again.
	b.store.failAdd = errors.New("down")
	noAmount.ID = "10"
	if err := b.HandleTransfer(t.Context(), noAmount); err == nil {
		t.Fatal("no error although nothing was stored")
	}
}

// An order keeps the price and credits it was made with.
func TestTransfer_PackChangedSinceTheOrder(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	o := b.store.orders[b.buy(id, "small").ID]
	o.PriceVND, o.Credits = 19_000, 41
	b.store.orders[o.ID] = o
	b.receive(b.transfer("7", 19_000, o.Code))
	b.lastTransfer(1, domain.TransactionCredited, domain.Verdict{Credits: 41})
	b.receive(b.transfer("8", 25_000, o.Code))
	b.lastTransfer(2, domain.TransactionAttention, domain.Verdict{Credits: 41, Reason: domain.AttentionExcess})
	if b.paid(id) != 82 {
		t.Fatalf("balance = %d", b.paid(id))
	}
}

func TestTransfer_ReportedAgain(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "small")
	for range 3 {
		b.receive(b.transfer("7", 25_000, o.Code))
		b.receive(b.transfer("8", 1_000, "no code"))
	}
	if b.paid(id) != 30 || len(b.store.transfers) != 2 || len(b.owner.attention) != 1 {
		t.Fatalf("balance %d, %d transfers, %d mails", b.paid(id), len(b.store.transfers), len(b.owner.attention))
	}
}

func TestAttentionMail(t *testing.T) {
	b := newBench(t)
	o := b.buy(b.person(0, 0), "small")
	var left time.Duration
	b.owner.onSend = func(ctx context.Context) {
		at, ok := ctx.Deadline()
		if !ok || b.store.inTx {
			t.Error("a mail needs a deadline, and must come after the transaction")
		}
		left = time.Until(at)
	}

	// A mail that fails fails nothing else, and is sent by the next run.
	b.owner.err = errors.New("down")
	ctx, cancel := context.WithCancel(t.Context())
	b.receive(b.transfer("7", 10_000, o.Code))
	if left <= 0 || left >= 5*time.Second {
		t.Errorf("a mail may take %v", left)
	}
	b.receive(b.transfer("8", 11_000, o.Code))
	if n, err := b.NotifyAttention(ctx); err == nil || n != 0 {
		t.Fatalf("NotifyAttention = %d, %v", n, err)
	}
	cancel()
	b.owner.err = nil
	if n, err := b.NotifyAttention(t.Context()); err != nil || n != 2 {
		t.Fatalf("NotifyAttention = %d, %v", n, err)
	}
	got := b.owner.attention[0]
	if want := (domain.Attention{
		TransactionID: b.store.transfers[0].ID, ProviderID: "7", AmountVND: 10_000,
		Reason: domain.AttentionShort, OrderCode: o.Code, OccurredAt: b.clock,
	}); got != want {
		t.Fatalf("mail = %+v, want %+v", got, want)
	}

	// Sent at once: nothing is left for the job.
	b.receive(b.transfer("9", 12_000, o.Code))
	if n, err := b.NotifyAttention(t.Context()); err != nil || n != 0 || len(b.owner.attention) != 3 {
		t.Fatalf("NotifyAttention = %d, %v, %d mails", n, err, len(b.owner.attention))
	}

	b.owner.disabled = true
	b.receive(b.transfer("10", 13_000, o.Code))
	if n, err := b.NotifyAttention(t.Context()); err != nil || n != 0 || len(b.owner.attention) != 3 {
		t.Fatalf("without email: %d, %v", n, err)
	}
}

func TestAttentionMail_OneFailsTheOthersGo(t *testing.T) {
	b := newBench(t)
	o := b.buy(b.person(0, 0), "small")
	b.owner.err = errors.New("down")
	for _, id := range []string{"1", "2", "3"} {
		b.receive(b.transfer(id, 1_000, o.Code))
	}
	b.owner.err, b.owner.failing = nil, "1"
	if n, err := b.NotifyAttention(t.Context()); err == nil || n != 2 || len(b.owner.attention) != 2 {
		t.Fatalf("NotifyAttention = %d, %v", n, err)
	}
	b.owner.failing = ""
	if n, err := b.NotifyAttention(t.Context()); err != nil || n != 1 || b.owner.attention[2].ProviderID != "1" {
		t.Fatalf("NotifyAttention = %d, %v", n, err)
	}
}

// Every mail hangs. The run stops in time for the budget alert after it.
func TestAttentionMail_RunHasATimeLimit(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := newBench(t)
		o := b.buy(b.person(0, 0), "small")
		b.owner.disabled = true
		for i := range 30 {
			b.receive(b.transfer(strconv.Itoa(i+1), 1_000, o.Code))
		}
		b.owner.disabled, b.owner.err = false, errors.New("timeout")
		b.owner.onSend = func(ctx context.Context) { <-ctx.Done() }
		ctx, cancel := context.WithTimeout(t.Context(), time.Minute)
		defer cancel()
		start := time.Now()
		if n, err := b.NotifyAttention(ctx); err == nil || n != 0 {
			t.Fatalf("NotifyAttention = %d, %v", n, err)
		}
		if took := time.Since(start); took > 20*time.Second || ctx.Err() != nil {
			t.Fatalf("it took %v", took)
		}
	})
}

// The five seconds begin when the report comes in, not when it is stored.
func TestAttentionMail_SlowStorageCounts(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		b := newBench(t)
		o := b.buy(b.person(0, 0), "small")
		b.owner.err = errors.New("timeout")
		b.owner.onSend = func(ctx context.Context) { <-ctx.Done() }
		for i, slow := range []time.Duration{0, 3 * time.Second, 7 * time.Second} {
			b.store.addTakes = slow
			start := time.Now()
			b.receive(b.transfer(strconv.Itoa(i+1), 1_000, o.Code))
			if took, most := time.Since(start), max(slow, 5*time.Second); took > most {
				t.Errorf("storing took %v: the answer took %v", slow, took)
			}
		}
	})
}

// The payment service hung up. The money is stored, so the mail goes out too.
func TestAttentionMail_SurvivesACancelledRequest(t *testing.T) {
	b := newBench(t)
	o := b.buy(b.person(0, 0), "small")
	ctx, cancel := context.WithCancel(t.Context())
	b.store.onCommit = cancel
	b.owner.onSend = func(mail context.Context) {
		if ctx.Err() == nil || mail.Err() != nil {
			t.Errorf("request: %v, mail: %v", ctx.Err(), mail.Err())
		}
	}
	if err := b.HandleTransfer(ctx, b.transfer("7", 1_000, o.Code)); err != nil {
		t.Fatal(err)
	}
	b.store.onCommit = nil
	if len(b.owner.attention) != 1 || b.store.transfers[0].notifiedAt == nil {
		t.Fatalf("mails = %+v", b.owner.attention)
	}
}

// The older payment takes its own report first; the newer one, which only the
// list knows, is then another payment.
func TestReconcile_OldestFirst(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "small")
	older := b.transfer("1", 25_000, o.Code)
	b.receive(older)
	older.ID, older.Source = "1001", domain.SourceAPI
	newer := b.transfer("2", 25_000, o.Code)
	newer.ID, newer.Source, newer.OccurredAt = "1002", domain.SourceAPI, b.clock.Add(time.Minute)
	b.list.transfers = []domain.Transfer{newer, older}
	if n, err := b.Reconcile(t.Context(), b.clock); err != nil || n != 1 || b.paid(id) != 60 || len(b.owner.attention) != 0 {
		t.Fatalf("Reconcile = %d, %v; balance %d", n, err, b.paid(id))
	}
	b.lastTransfer(2, domain.TransactionCredited, domain.Verdict{Credits: 30})
}

func TestReconcile(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "small")
	api := func(tr domain.Transfer, id string) domain.Transfer {
		tr.ID, tr.Source = id, domain.SourceAPI
		return tr
	}
	known, otherID := b.transfer("1", 25_000, o.Code), b.transfer("2", 25_000, o.Code)
	b.receive(known)
	b.receive(otherID)
	out := b.transfer("5", 25_000, o.Code)
	out.Incoming = false
	b.list.transfers = []domain.Transfer{
		api(known, "1"), api(otherID, "1002"), api(b.transfer("3", 25_000, o.Code), "3"), api(b.transfer("4", 500, "?"), "4"), api(out, "5"),
	}
	n, err := b.Reconcile(t.Context(), b.clock)
	if err != nil || n != 2 || b.paid(id) != 90 || len(b.store.transfers) != 4 {
		t.Fatalf("Reconcile = %d, %v; balance %d, %d transfers", n, err, b.paid(id), len(b.store.transfers))
	}
	if !b.list.gotFrom.Equal(b.clock.AddDate(0, 0, -3)) {
		t.Fatalf("asked from %v", b.list.gotFrom)
	}
	// The mail is left to the next step of the job.
	if len(b.owner.attention) != 0 {
		t.Fatal("mail sent")
	}
	if n, err := b.Reconcile(t.Context(), b.clock); err != nil || n != 0 || b.paid(id) != 90 {
		t.Fatalf("again = %d, %v", n, err)
	}
	// The webhook comes after all, with an id of its own.
	late := b.transfer("77", 25_000, o.Code)
	late.Reference = "FT3"
	b.receive(late)
	b.receive(late)
	if b.paid(id) != 90 {
		t.Fatalf("balance = %d", b.paid(id))
	}

	b.list.err = errors.New("wrong shape")
	b.list.transfers = nil
	if n, err := b.Reconcile(t.Context(), b.clock); err == nil || n != 0 {
		t.Fatalf("Reconcile = %d, %v", n, err)
	}
	// What came of a list counts, and so does what is wrong with it.
	bad, elsewhere, outgoing := api(b.transfer("", 0, o.Code), ""), api(b.transfer("91", 0, "?"), "91"), api(b.transfer("92", 0, o.Code), "92")
	bad.Unreadable = "transaction 1 (id)"
	elsewhere.Unreadable, elsewhere.Account = "transaction 2 (amount_in)", "999"
	outgoing.Unreadable, outgoing.Incoming = "transaction 3 (id)", false
	otherOrder := elsewhere
	otherOrder.Unreadable, otherOrder.Content = "transaction 4 (amount_in)", o.Code
	b.list.transfers = []domain.Transfer{bad, elsewhere, outgoing, otherOrder, api(b.transfer("90", 25_000, o.Code), "90")}
	b.list.err = errors.New("the list is full")
	n, err = b.Reconcile(t.Context(), b.clock)
	if err == nil || n != 1 || b.paid(id) != 120 {
		t.Fatalf("Reconcile = %d, %v; balance %d", n, err, b.paid(id))
	}
	if got := err.Error(); !containsAll(got, "the list is full", "2 listed transfers", "transaction 1 (id)", "transaction 4 (amount_in)") ||
		strings.Contains(got, "transaction 2") || strings.Contains(got, "transaction 3") || strings.Contains(got, o.Code) {
		t.Fatalf("error = %v", err)
	}
	b.TransferList = nil
	if n, err := b.Reconcile(t.Context(), b.clock); err != nil || n != 0 {
		t.Fatalf("without a token = %d, %v", n, err)
	}
}

// What the two sources say about one order, whichever comes first.
func TestTransfer_FromBothSources(t *testing.T) {
	for name, tc := range map[string]struct {
		change         func(second *domain.Transfer)
		credits, count int
		reason         domain.AttentionReason
	}{
		"the same":             {func(*domain.Transfer) {}, 30, 1, ""},
		"another id":           {func(tr *domain.Transfer) { tr.ID = "1007" }, 30, 1, ""},
		"another reference":    {func(tr *domain.Transfer) { tr.Reference = "FT8" }, 30, 2, domain.AttentionPossibleRepeat},
		"both are different":   {func(tr *domain.Transfer) { tr.ID, tr.Reference = "8", "FT8" }, 30, 2, domain.AttentionPossibleRepeat},
		"another time":         {func(tr *domain.Transfer) { tr.OccurredAt = tr.OccurredAt.Add(time.Hour) }, 30, 2, domain.AttentionPossibleRepeat},
		"no reference":         {func(tr *domain.Transfer) { tr.Reference = " " }, 30, 1, ""},
		"another amount":       {func(tr *domain.Transfer) { tr.AmountVND = 26_000 }, 60, 2, domain.AttentionExcess},
		"nothing but the code": {func(tr *domain.Transfer) { tr.ID, tr.Reference = "8", "" }, 30, 2, domain.AttentionPossibleRepeat},
	} {
		for _, webhookFirst := range []bool{true, false} {
			b := newBench(t)
			id := b.person(0, 0)
			o := b.buy(id, "small")
			first, second := b.transfer("7", 25_000, o.Code), b.transfer("7", 25_000, o.Code)
			tc.change(&second)
			if webhookFirst {
				second.Source = domain.SourceAPI
			} else {
				first.Source = domain.SourceAPI
			}
			for range 2 {
				b.receive(first)
				b.receive(second)
			}
			if b.paid(id) != tc.credits || len(b.store.transfers) != tc.count || b.store.transfers[tc.count-1].Reason != tc.reason {
				t.Errorf("%s, webhook first %v: balance %d, transfers %+v", name, webhookFirst, b.paid(id), b.store.transfers)
			}
			want := first.AmountVND
			if tc.credits == 60 {
				want += second.AmountVND
			}
			if v := b.order(id, o.ID); v.ReceivedVND != want {
				t.Errorf("%s: received %d, want %d", name, v.ReceivedVND, want)
			}
		}
	}
}

func TestTransfer_IDUsedForAnother(t *testing.T) {
	logs := captureLogs(t)
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "small")
	b.receive(b.transfer("7", 25_000, o.Code))
	for i, change := range []func(*domain.Transfer){
		func(tr *domain.Transfer) { tr.AmountVND = 59_000 },
		func(tr *domain.Transfer) { tr.Reference = "FT8" },
	} {
		other := b.transfer("7", 25_000, o.Code)
		change(&other)
		for range 3 {
			b.receive(other)
		}
		b.lastTransfer(i+2, domain.TransactionAttention, domain.Verdict{Reason: domain.AttentionIDReused})
	}
	if b.paid(id) != 30 || len(b.owner.attention) != 2 {
		t.Fatalf("balance %d, %d mails", b.paid(id), len(b.owner.attention))
	}
	if got := logs.String(); !containsAll(got, "level=ERROR", "one id for two transfers") || strings.Contains(got, o.Code) {
		t.Fatalf("logs = %s", got)
	}
}

func TestAlertBudget(t *testing.T) {
	b := newBench(t)
	month := domain.MonthOf(b.clock)
	steps := func() (out []int) {
		for _, a := range b.owner.budget {
			out = append(out, a.Step)
		}
		return out
	}
	at := func(total int64, want ...int) {
		t.Helper()
		b.store.months[month] = domain.Spend{Total: total}
		for range 2 {
			if err := b.AlertBudget(t.Context(), b.clock); err != nil {
				t.Fatal(err)
			}
		}
		if got := steps(); !slices.Equal(got, want) {
			t.Fatalf("at %d: mails %v, want %v", total, got, want)
		}
	}
	at(24_999_999)
	at(25_000_000, 50)
	at(39_999_999, 50)
	b.store.months[month] = domain.Spend{Total: 45_000_000}
	b.owner.err = errors.New("down")
	if err := b.AlertBudget(t.Context(), b.clock); err == nil {
		t.Fatal("a failed mail must be reported")
	}
	b.owner.err = nil
	at(45_000_000, 50, 80)
	at(20_000_000, 50, 80)
	at(49_999_999, 50, 80, 100)
	if a := b.owner.budget[2]; a.Used != 49_999_999 || a.Limit != 50_000_000 || !a.Month.Equal(month) || !a.ResumesAt.Equal(nextMonth) {
		t.Fatalf("alert = %+v", a)
	}

	b.clock, month = nextMonth, domain.MonthOf(nextMonth)
	at(1, 50, 80, 100)
	// Several steps at once are one mail.
	at(42_000_000, 50, 80, 100, 80)
	b.owner.disabled = true
	at(50_000_000, 50, 80, 100, 80)
}

// The steps are those of a limit: with another one they start again.
func TestAlertBudget_AfterTheLimitIsRaised(t *testing.T) {
	b := newBench(t)
	month := domain.MonthOf(b.clock)
	at := func(total int64, want ...domain.BudgetAlert) {
		t.Helper()
		b.owner.budget = nil
		b.store.months[month] = domain.Spend{Total: total}
		for range 2 {
			if err := b.AlertBudget(t.Context(), b.clock); err != nil {
				t.Fatal(err)
			}
		}
		if len(b.owner.budget) != len(want) {
			t.Fatalf("at %d: mails %+v, want %+v", total, b.owner.budget, want)
		}
		for i, a := range b.owner.budget {
			if a.Step != want[i].Step || a.Limit != want[i].Limit {
				t.Fatalf("at %d: mail %+v, want %+v", total, a, want[i])
			}
		}
	}
	at(50_000_000, domain.BudgetAlert{Step: 100, Limit: 50_000_000})
	b.settings.Budget.Total = 100_000_000
	at(49_000_000)
	at(50_000_000, domain.BudgetAlert{Step: 50, Limit: 100_000_000})
	at(80_000_000, domain.BudgetAlert{Step: 80, Limit: 100_000_000})
	at(79_000_000) // a settle gives money back
	at(80_000_000)
	at(100_000_000, domain.BudgetAlert{Step: 100, Limit: 100_000_000})
}

func TestHold_LogsTheMomentTheBudgetIsUsedUp(t *testing.T) {
	logs := captureLogs(t)
	b := newBench(t, func(s *Settings) { s.Budget = domain.Spend{Trial: 1, Total: 2*domain.ReserveMicros + 5} })
	id := b.person(0, 3)
	b.hold(id)
	if logs.Len() != 0 {
		t.Fatalf("too early: %s", logs)
	}
	b.hold(id)
	if got := logs.String(); !containsAll(got, "level=ERROR", "budget") {
		t.Fatalf("logs = %q", got)
	}
}
