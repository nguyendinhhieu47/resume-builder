package app

import (
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
)

// newcomer is a confirmed account without a decision about free credits.
func (b *bench) newcomer(email string) uuid.UUID {
	id := uuid.New()
	b.people[id] = domain.AccountStatus{Registered: true, EmailConfirmed: true, Email: email}
	return id
}

func (b *bench) visit(id uuid.UUID, ip string) Overview {
	b.t.Helper()
	o, err := b.Overview(b.t.Context(), id, ip)
	if err != nil {
		b.t.Fatalf("Overview: %v", err)
	}
	return o
}

func TestTrial_GivenOnceAfterConfirming(t *testing.T) {
	b := newBench(t)
	id := uuid.New()
	b.people[id] = domain.AccountStatus{Registered: true, Email: "an@example.com"}
	if o := b.visit(id, "ip"); o.Free != 0 || o.TrialPending || o.TrialUsedBefore || b.store.accounts[id].TrialDecidedAt != nil {
		t.Fatalf("before confirming: %+v", o)
	}
	b.people[id] = domain.AccountStatus{Registered: true, EmailConfirmed: true, Email: "an@example.com"}
	for range 2 {
		if o := b.visit(id, "ip"); o.Free != 3 || !o.Available || o.Next != domain.KindFree || o.TrialPending || o.TrialUsedBefore {
			t.Fatalf("overview = %+v", o)
		}
	}
	if len(b.store.entries) != 1 {
		t.Fatalf("entries = %+v", b.store.entries)
	}
	if e := b.store.entries[0]; e.Reason != domain.ReasonTrial || e.Delta != 3 || e.Kind != domain.KindFree {
		t.Fatalf("entry = %+v", e)
	}
	// A new address later is no second trial.
	b.people[id] = domain.AccountStatus{Registered: true, EmailConfirmed: true, Email: "new@example.com"}
	if o := b.visit(id, "ip"); o.Free != 3 {
		t.Fatalf("after changing the address: %+v", o)
	}
}

// Hold has no address to limit by, so it gives nothing.
func TestTrial_NotDecidedByHold(t *testing.T) {
	b := newBench(t)
	id := b.newcomer("an@example.com")
	if _, err := b.Hold(t.Context(), id, domain.FeatureChat); err == nil {
		t.Fatal("Hold gave free credits")
	}
	if b.store.accounts[id].TrialDecidedAt != nil {
		t.Fatal("Hold decided about free credits")
	}
}

func TestTrial_SameMailboxOnce(t *testing.T) {
	b := newBench(t)
	b.visit(b.newcomer("an.nguyen@gmail.com"), "ip-1")
	second := b.newcomer("AnNguyen+2@googlemail.com")
	for range 2 { // also on every later visit
		if o := b.visit(second, "ip-2"); o.Free != 0 || o.Reason != "CREDITS_EXHAUSTED" || !o.TrialUsedBefore || o.TrialPending {
			t.Fatalf("overview = %+v", o)
		}
	}
	if b.store.accounts[second].TrialDecidedAt == nil {
		t.Fatal("a used address must be decided too")
	}
	for hash := range b.store.addresses {
		if hash != "hashed:annguyen@gmail.com" {
			t.Fatalf("remembered %q", hash)
		}
	}
	// It used up none of that address's three grants.
	for i, mail := range []string{"a@example.com", "b@example.com", "c@example.com"} {
		if o := b.visit(b.newcomer(mail), "ip-2"); o.Free != 3 {
			t.Fatalf("grant %d = %+v", i+1, o)
		}
	}
}

func TestTrial_ThreeADayFromOneIP(t *testing.T) {
	b := newBench(t)
	for _, mail := range []string{"a@example.com", "b@example.com", "c@example.com"} {
		if o := b.visit(b.newcomer(mail), "ip"); o.Free != 3 {
			t.Fatalf("%s: %+v", mail, o)
		}
	}
	fourth := b.newcomer("d@example.com")
	for range 2 {
		if o := b.visit(fourth, "ip"); o.Free != 0 || !o.TrialPending || o.TrialUsedBefore {
			t.Fatalf("fourth = %+v", o)
		}
	}
	if b.store.accounts[fourth].TrialDecidedAt != nil || len(b.store.addresses) != 3 {
		t.Fatal("a refused grant must decide nothing")
	}
	if o := b.visit(b.newcomer("e@example.com"), "other-ip"); o.Free != 3 {
		t.Fatalf("other address = %+v", o)
	}
	b.clock = b.clock.Add(24 * time.Hour)
	if o := b.visit(fourth, "ip"); o.Free != 3 || o.TrialPending || o.TrialUsedBefore {
		t.Fatalf("the next day = %+v", o)
	}
}

func TestHistory(t *testing.T) {
	b := newBench(t)
	id := b.newcomer("an@example.com")
	b.visit(id, "ip")
	b.settle(b.hold(id), true, 100)
	returned := b.hold(id)
	b.settle(returned, false, 0)
	b.hold(b.person(0, 1)) // somebody else's

	page, err := b.History(t.Context(), id, 0)
	if err != nil || page.Next != 0 || len(page.Items) != 3 {
		t.Fatalf("history = %+v, %v", page, err)
	}
	sum := 0
	for i, want := range []struct {
		reason  domain.EntryReason
		delta   int
		feature domain.Feature
	}{
		{domain.ReasonReturn, 0, domain.FeatureChat}, // one row, no loss
		{domain.ReasonHold, -1, domain.FeatureChat},
		{domain.ReasonTrial, 3, ""},
	} {
		got := page.Items[i]
		if got.Reason != want.reason || got.Delta != want.delta || got.Feature != want.feature || got.Kind != domain.KindFree {
			t.Errorf("row %d = %+v, want %+v", i, got, want)
		}
		sum += got.Delta
	}
	if free := b.store.accounts[id].Balance.Free; sum != free {
		t.Fatalf("the rows add up to %d, the balance is %d", sum, free)
	}

	for range historyPage {
		b.credit(id, domain.KindPaid, 1)
	}
	page, err = b.History(t.Context(), id, 0)
	if err != nil || len(page.Items) != historyPage || page.Next == 0 {
		t.Fatalf("first page: %d rows, next %d, %v", len(page.Items), page.Next, err)
	}
	rest, err := b.History(t.Context(), id, page.Next)
	if err != nil || len(rest.Items) != 3 || rest.Next != 0 || rest.Items[0].ID >= page.Items[historyPage-1].ID {
		t.Fatalf("second page = %+v, %v", rest, err)
	}
}
