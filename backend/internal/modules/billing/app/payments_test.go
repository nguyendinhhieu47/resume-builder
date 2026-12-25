package app

import (
	"context"
	"errors"
	"slices"
	"testing"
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

func TestTransfer_IgnoresWhatIsNotOurs(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "small")
	out, elsewhere := b.transfer("1", 25_000, o.Code), b.transfer("2", 25_000, o.Code)
	out.Incoming = false
	elsewhere.Account = "999"
	for _, tr := range []domain.Transfer{out, elsewhere, b.transfer("3", 0, o.Code)} {
		b.receive(tr)
	}
	if len(b.store.transfers) != 0 || b.paid(id) != 0 || len(b.owner.attention) != 0 {
		t.Fatalf("stored %+v", b.store.transfers)
	}
	virtual := elsewhere
	virtual.SubAccount = "0123456789"
	b.receive(virtual)
	if got := b.lastTransfer(1, domain.TransactionCredited, domain.Verdict{Credits: 30}); got.Account != "0123456789" {
		t.Fatalf("account = %q", got.Account)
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
	if b.list.gotAccount != "0123456789" || !b.list.gotFrom.Equal(b.clock.AddDate(0, 0, -3)) {
		t.Fatalf("asked for %s from %v", b.list.gotAccount, b.list.gotFrom)
	}
	// The mail is left to the next step of the job.
	if len(b.owner.attention) != 0 {
		t.Fatal("mail sent")
	}
	if n, err := b.Reconcile(t.Context(), b.clock); err != nil || n != 0 || b.paid(id) != 90 {
		t.Fatalf("again = %d, %v", n, err)
	}
	// The webhook comes after all, with an id of its own.
	b.receive(b.transfer("3", 25_000, o.Code))
	late := b.transfer("77", 25_000, o.Code)
	late.Reference = "FT3"
	b.receive(late)
	if b.paid(id) != 90 {
		t.Fatalf("balance = %d", b.paid(id))
	}

	b.list.err = errors.New("wrong shape")
	b.list.transfers = nil
	if n, err := b.Reconcile(t.Context(), b.clock); err == nil || n != 0 {
		t.Fatalf("Reconcile = %d, %v", n, err)
	}
	b.TransferList = nil
	if n, err := b.Reconcile(t.Context(), b.clock); err != nil || n != 0 {
		t.Fatalf("without a token = %d, %v", n, err)
	}
}

func TestTransfers_WithoutReferenceAreNeverMerged(t *testing.T) {
	b := newBench(t)
	id := b.person(0, 0)
	o := b.buy(id, "small")
	first, second := b.transfer("1", 25_000, o.Code), b.transfer("2", 25_000, o.Code)
	first.Reference, second.Reference = "", " "
	second.Source = domain.SourceAPI
	b.receive(first)
	b.receive(second)
	if b.paid(id) != 60 {
		t.Fatalf("balance = %d", b.paid(id))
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
