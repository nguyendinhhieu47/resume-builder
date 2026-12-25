package domain

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestCompare(t *testing.T) {
	at := time.Date(2026, 12, 25, 3, 0, 0, 0, time.UTC)
	order, other := uuid.New(), uuid.New()
	// Reported by the webhook, and now a report comes from the list.
	base := StoredTransfer{RowID: uuid.New(), OrderID: &order, Transfer: Transfer{
		Provider: "sepay", ID: "1", Source: SourceWebhook, Account: "0123", AmountVND: 25_000, Reference: "77", OccurredAt: at,
	}}
	type report struct {
		Transfer
		order *uuid.UUID
	}
	for name, tc := range map[string]struct {
		change func(stored *StoredTransfer, r *report)
		want   Match
	}{
		"all agrees":          {func(*StoredTransfer, *report) {}, MatchCounterpart},
		"a few minutes apart": {func(_ *StoredTransfer, r *report) { r.OccurredAt = at.Add(-5 * time.Minute) }, MatchCounterpart},
		"another id":          {func(_ *StoredTransfer, r *report) { r.ID = "900" }, MatchCounterpart},
		"no order on both":    {func(s *StoredTransfer, r *report) { s.OrderID, r.order = nil, nil }, MatchCounterpart},
		"reported again":      {func(s *StoredTransfer, _ *report) { s.OtherID, s.OtherReference = "1", "77" }, MatchRepeat},
		"reported again without time": {func(s *StoredTransfer, r *report) {
			s.OtherID, s.OtherReference, r.OccurredAt = "1", "77", at.AddDate(0, 1, 0)
		}, MatchRepeat},
		"same source, same id":                   {func(_ *StoredTransfer, r *report) { r.Source = SourceWebhook }, MatchRepeat},
		"same source, another id":                {func(_ *StoredTransfer, r *report) { r.Source, r.ID = SourceWebhook, "2" }, MatchNone},
		"same id, another amount":                {func(_ *StoredTransfer, r *report) { r.Source, r.AmountVND = SourceWebhook, 1 }, MatchIDReused},
		"same id, another reference":             {func(_ *StoredTransfer, r *report) { r.Source, r.Reference = SourceWebhook, "78" }, MatchIDReused},
		"same id, another account":               {func(_ *StoredTransfer, r *report) { r.Source, r.Account = SourceWebhook, "9" }, MatchIDReused},
		"known counterpart, new amount":          {func(s *StoredTransfer, r *report) { s.OtherID, s.OtherReference, r.AmountVND = "1", "77", 1 }, MatchIDReused},
		"other source has the id":                {func(_ *StoredTransfer, r *report) { r.AmountVND, r.Reference, r.order = 1, "78", &other }, MatchNone},
		"another time":                           {func(_ *StoredTransfer, r *report) { r.OccurredAt = at.Add(5*time.Minute + time.Second) }, MatchDoubtful},
		"the row has its counterpart":            {func(s *StoredTransfer, _ *report) { s.OtherID = "800" }, MatchNone},
		"another account":                        {func(_ *StoredTransfer, r *report) { r.Account = "9" }, MatchDoubtful},
		"no reference in the report":             {func(_ *StoredTransfer, r *report) { r.Reference = "" }, MatchCounterpart},
		"another id, no reference in the report": {func(_ *StoredTransfer, r *report) { r.ID = "900"; r.Reference = "" }, MatchDoubtful},
		"no reference in the row":                {func(s *StoredTransfer, _ *report) { s.Reference = "" }, MatchCounterpart},
		"another id, no reference in the row":    {func(s *StoredTransfer, r *report) { r.ID = "900"; s.Reference = "" }, MatchDoubtful},
		"no reference at all":                    {func(s *StoredTransfer, r *report) { s.Reference, r.Reference = "", "" }, MatchCounterpart},
		"another id, no reference at all":        {func(s *StoredTransfer, r *report) { r.ID = "900"; s.Reference, r.Reference = "", "" }, MatchDoubtful},
		"no reference, months later": {func(s *StoredTransfer, r *report) {
			s.Reference, r.Reference, r.OccurredAt = "", "", at.AddDate(0, 0, 29)
		}, MatchDoubtful},
		"another reference":        {func(_ *StoredTransfer, r *report) { r.Reference = "78" }, MatchDoubtful},
		"another id and reference": {func(_ *StoredTransfer, r *report) { r.ID, r.Reference = "900", "78" }, MatchDoubtful},
		"another id and reference, another time": {func(_ *StoredTransfer, r *report) {
			r.ID, r.Reference, r.OccurredAt = "900", "78", at.Add(5*time.Minute+time.Second)
		}, MatchNone},
		"another id, reference and account": {func(_ *StoredTransfer, r *report) { r.ID, r.Reference, r.Account = "900", "78", "9" }, MatchNone},
		"another reference, another time":   {func(_ *StoredTransfer, r *report) { r.Reference, r.OccurredAt = "78", at.Add(time.Hour) }, MatchNone},
		"another reference, another order":  {func(_ *StoredTransfer, r *report) { r.Reference, r.order = "78", &other }, MatchNone},
		"another reference, no order":       {func(s *StoredTransfer, r *report) { r.Reference, s.OrderID, r.order = "78", nil, nil }, MatchDoubtful},
		"no reference, no order":            {func(s *StoredTransfer, r *report) { r.Reference, s.OrderID, r.order = "", nil, nil }, MatchCounterpart},
		"absorbed without a reference":      {func(s *StoredTransfer, r *report) { s.OtherID, r.Reference = "1", "" }, MatchRepeat},
		"absorbed, now another reference":   {func(s *StoredTransfer, r *report) { s.OtherID, r.Reference = "1", "78" }, MatchIDReused},
		"another amount":                    {func(_ *StoredTransfer, r *report) { r.AmountVND = 26_000 }, MatchNone},
		"another order":                     {func(_ *StoredTransfer, r *report) { r.order = &other }, MatchNone},
		"code lost in the row":              {func(s *StoredTransfer, _ *report) { s.OrderID = nil }, MatchDoubtful},
		"an old row without an order":       {func(s *StoredTransfer, r *report) { s.OrderID, r.OccurredAt = nil, at.AddDate(0, 3, 0) }, MatchNone},
		"the row could not be read":         {func(s *StoredTransfer, _ *report) { s.Unreadable = "time" }, MatchDoubtful},
		"the report could not be read":      {func(_ *StoredTransfer, r *report) { r.Unreadable = "time" }, MatchNone},
		"unreadable and reported again":     {func(_ *StoredTransfer, r *report) { r.Unreadable, r.Source = "time", SourceWebhook }, MatchRepeat},
	} {
		stored, r := base, report{Transfer: base.Transfer, order: &order}
		r.Source = SourceAPI
		tc.change(&stored, &r)
		if got, row := Compare(r.Transfer, r.order, []StoredTransfer{stored}); got != tc.want || (row != nil) != (tc.want == MatchCounterpart) {
			t.Errorf("%s: %q, want %q (row %v)", name, got, tc.want, row != nil)
		}
		// The same the other way round.
		stored.Source, r.Source = flip(stored.Source), flip(r.Source)
		if got, _ := Compare(r.Transfer, r.order, []StoredTransfer{stored}); got != tc.want {
			t.Errorf("%s, the list first: %q, want %q", name, got, tc.want)
		}
	}

	// Seconds apart and no reference: the id tells which is which.
	first, last := base, base
	first.Reference, last.Reference = "", ""
	last.RowID, last.ID, last.OccurredAt = uuid.New(), "2", at.Add(5*time.Second)
	for _, want := range []StoredTransfer{first, last} {
		again := want.Transfer
		again.Source = SourceAPI
		if got, row := Compare(again, &order, []StoredTransfer{first, last}); got != MatchCounterpart || row.RowID != want.RowID {
			t.Errorf("by id: %q", got)
		}
	}

	// Two payments with one reference: each row takes the report nearest to it.
	// The id says something only when it is equal.
	second := base
	second.RowID, second.ID, second.OccurredAt = uuid.New(), "2", at.Add(2*time.Minute)
	late := second.Transfer
	late.Source, late.ID = SourceAPI, "900"
	if got, row := Compare(late, &order, []StoredTransfer{base, second}); got != MatchCounterpart || row.RowID != second.RowID {
		t.Errorf("nearest: %q", got)
	}
}

func flip(s TransferSource) TransferSource {
	if s == SourceAPI {
		return SourceWebhook
	}
	return SourceAPI
}

func TestJudge(t *testing.T) {
	user := uuid.New()
	at := time.Date(2026, 12, 25, 3, 0, 0, 0, time.UTC)
	order := &Order{UserID: &user, PriceVND: 25_000, Credits: 30, CreatedAt: at}
	pay := func(amount int64) Transfer { return Transfer{AmountVND: amount, OccurredAt: at} }
	broken := pay(25_000)
	broken.Unreadable = "time"
	for name, tc := range map[string]struct {
		order *Order
		t     Transfer
		ours  bool
		match Match
		want  Verdict
	}{
		"plain":                    {order, pay(25_000), true, MatchNone, Verdict{Credits: 30}},
		"doubtful":                 {order, pay(25_000), true, MatchDoubtful, Verdict{Reason: AttentionPossibleRepeat}},
		"doubtful excess":          {order, pay(26_000), true, MatchDoubtful, Verdict{Reason: AttentionPossibleRepeat}},
		"doubtful without order":   {nil, pay(25_000), true, MatchDoubtful, Verdict{Reason: AttentionPossibleRepeat}},
		"doubtful and too little":  {order, pay(1), true, MatchDoubtful, Verdict{Reason: AttentionPossibleRepeat}},
		"id used before":           {order, pay(25_000), true, MatchIDReused, Verdict{Reason: AttentionIDReused}},
		"another account":          {order, pay(25_000), false, MatchNone, Verdict{Reason: AttentionOtherAccount}},
		"unreadable":               {order, broken, true, MatchNone, Verdict{Reason: AttentionUnreadable}},
		"unreadable without order": {nil, broken, true, MatchNone, Verdict{Reason: AttentionUnreadable}},
	} {
		if got := Judge(tc.order, tc.t, tc.ours, tc.match); got != tc.want {
			t.Errorf("%s: %+v, want %+v", name, got, tc.want)
		}
	}
}
