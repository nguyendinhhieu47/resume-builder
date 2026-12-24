package domain

import (
	"testing"
	"time"
)

func TestCalendarFollowsVietnam(t *testing.T) {
	// 23:30 on 31 December in Vietnam, then 00:30 on 1 January: both 31 December in UTC.
	before := time.Date(2026, 12, 31, 16, 30, 0, 0, time.UTC)
	after := before.Add(time.Hour)
	midnight := time.Date(2026, 12, 31, 17, 0, 0, 0, time.UTC)

	if got := NextDay(before); !got.Equal(midnight) || got.Location() != time.UTC {
		t.Errorf("NextDay = %v, want %v", got, midnight)
	}
	if got := NextMonth(before); !got.Equal(midnight) || got.Location() != time.UTC {
		t.Errorf("NextMonth = %v, want %v", got, midnight)
	}
	if got := StartOfDay(after); !got.Equal(midnight) {
		t.Errorf("StartOfDay = %v, want %v", got, midnight)
	}
	if got, want := DateOf(after), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Errorf("DateOf = %v, want %v", got, want)
	}
	if got, want := MonthOf(before), time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Errorf("MonthOf before midnight = %v, want %v", got, want)
	}
	if got, want := MonthOf(after), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Errorf("MonthOf after midnight = %v, want %v", got, want)
	}
}

func TestTrialAddress(t *testing.T) {
	for in, want := range map[string]string{
		"An.Nguyen+cv@Gmail.com":     "annguyen@gmail.com",
		"a.n.nguyen@googlemail.com":  "annguyen@gmail.com",
		"an.nguyen+x+y@example.com":  "an.nguyen@example.com",
		"AN.NGUYEN@EXAMPLE.COM":      "an.nguyen@example.com",
		" an@example.com ":           "an@example.com",
		"+only@example.com":          "+only@example.com",
		"an@notgmail.com":            "an@notgmail.com",
		"a.n@mail.gmail.com.example": "a.n@mail.gmail.com.example",
	} {
		if got := TrialAddress(in); got != want {
			t.Errorf("TrialAddress(%q) = %q, want %q", in, got, want)
		}
	}
}

// Several reasons can apply at once: the first one a person can act on is given.
func TestDecide_OneReasonInOrder(t *testing.T) {
	now := time.Date(2026, 12, 25, 3, 0, 0, 0, time.UTC)
	limit := Spend{Trial: 5_000_000, Total: 50_000_000}
	s := Standing{ReturnedOrHeld: MaxReturnsPerDay, Month: limit}
	expect := func(code string, resumesAt time.Time) {
		t.Helper()
		d := s.Decide(now, limit)
		if d.Refusal == nil || d.Refusal.Code != code || d.Kind != "" {
			t.Fatalf("decision = %+v, want %s", d, code)
		}
		if resumesAt.IsZero() != (d.ResumesAt == nil) || (d.ResumesAt != nil && !d.ResumesAt.Equal(resumesAt)) {
			t.Fatalf("%s: resumesAt = %v, want %v", code, d.ResumesAt, resumesAt)
		}
		if meta, ok := d.Refusal.Meta["resumesAt"].(time.Time); ok != (d.ResumesAt != nil) || (ok && !meta.Equal(resumesAt)) {
			t.Fatalf("%s: meta = %v, want the same moment", code, d.Refusal.Meta)
		}
	}

	expect(CodeRegistrationRequired, time.Time{})
	s.Account.Registered = true
	expect(CodeEmailNotVerified, time.Time{})
	s.Account.EmailConfirmed = true
	expect(CodeNotConfigured, time.Time{})
	s.Configured = true
	expect(CodePausedToday, time.Date(2026, 12, 25, 17, 0, 0, 0, time.UTC))
	s.ReturnedOrHeld--
	expect(CodeBudgetReached, time.Date(2026, 12, 31, 17, 0, 0, 0, time.UTC))
	s.Month = Spend{}
	expect(CodeCreditsExhausted, time.Time{})
	s.Balance.Paid = 1
	if d := s.Decide(now, limit); d.Refusal != nil || d.Kind != KindPaid {
		t.Fatalf("decision = %+v, want paid", d)
	}
}

// A budget holds one whole reservation more, or it is reached.
func TestDecide_BudgetEdges(t *testing.T) {
	limit := Spend{Trial: 100_000, Total: 200_000}
	base := Standing{
		Access:  Access{Account: AccountStatus{Registered: true, EmailConfirmed: true}, Configured: true},
		Balance: Balance{Free: 1, Paid: 1},
	}
	for name, tc := range map[string]struct {
		used      Spend
		kind      Kind
		code      string
		exhausted bool
	}{
		"room for exactly one trial": {Spend{80_000, 80_000}, KindFree, "", false},
		"trial one micro short":      {Spend{80_001, 80_001}, KindPaid, "", true},
		"total exactly one":          {Spend{0, 180_000}, KindFree, "", false},
		"total one micro short":      {Spend{0, 180_001}, "", CodeBudgetReached, false},
	} {
		s := base
		s.Month = tc.used
		d := s.Decide(time.Now(), limit)
		code := ""
		if d.Refusal != nil {
			code = d.Refusal.Code
		}
		if d.Kind != tc.kind || code != tc.code || d.TrialExhausted != tc.exhausted {
			t.Errorf("%s: %+v", name, d)
		}
	}
}

func TestPacks(t *testing.T) {
	want := []Pack{{"small", 25_000, 30}, {"medium", 59_000, 80}, {"large", 99_000, 150}}
	got := Packs()
	if len(got) != len(want) {
		t.Fatalf("packs = %v", got)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("pack %d = %v, want %v", i, got[i], want[i])
		}
		if p, ok := PackByID(string(want[i].ID)); !ok || p != want[i] {
			t.Errorf("PackByID(%s) = %v, %v", want[i].ID, p, ok)
		}
	}
	if _, ok := PackByID("huge"); ok {
		t.Error("an unknown pack was found")
	}
	got[0].Credits = 1
	if Packs()[0].Credits != 30 {
		t.Error("a caller changed the packs")
	}
}
