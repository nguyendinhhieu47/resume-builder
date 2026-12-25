package domain

import (
	"time"

	"github.com/google/uuid"
)

const (
	// clockSkew is how far apart two sources may put one transfer.
	clockSkew = 5 * time.Minute
	// orderDoubt is how long a transfer without an order can be mistaken for one
	// with an order, when everything else agrees.
	orderDoubt = 24 * time.Hour
)

// Match is what a reported transfer is to the stored ones.
type Match string

const (
	// MatchNone: it is another transfer.
	MatchNone Match = "none"
	// MatchRepeat: the same source reported it before.
	MatchRepeat Match = "repeat"
	// MatchCounterpart: the other source reported it before.
	MatchCounterpart Match = "counterpart"
	// MatchDoubtful: the other source may have reported it before.
	MatchDoubtful Match = "doubtful"
	// MatchIDReused: the same source used the id for a different transfer.
	MatchIDReused Match = "id_reused"
)

// StoredTransfer is a stored transfer, as far as Compare needs it.
type StoredTransfer struct {
	RowID   uuid.UUID
	OrderID *uuid.UUID
	// OtherID is the id under which the other source reported it too; empty
	// until then. One row stands for one transfer of each source at most.
	OtherID string
	Transfer
}

// Compare says whether a transfer is stored already. A real payment must not
// vanish and none may count twice, so only a full agreement makes it known, and
// what could be the same is doubtful. With MatchCounterpart comes the row.
func Compare(t Transfer, orderID *uuid.UUID, stored []StoredTransfer) (Match, *StoredTransfer) {
	var counterpart *StoredTransfer
	idReused, doubtful := false, false
	for i := range stored {
		s := &stored[i]
		id := s.ID
		if s.Source != t.Source {
			id = s.OtherID
		}
		if id == t.ID {
			if s.AmountVND == t.AmountVND && s.Reference == t.Reference && s.Account == t.Account {
				return MatchRepeat, nil
			}
			idReused = true
		}
		// Two ids in one source are two transfers, however alike they are.
		if s.Source == t.Source {
			continue
		}
		switch {
		case s.isCounterpartOf(t, orderID):
			if counterpart == nil || apart(s.OccurredAt, t.OccurredAt) < apart(counterpart.OccurredAt, t.OccurredAt) {
				counterpart = s
			}
		case s.mayBe(t, orderID):
			doubtful = true
		}
	}
	switch {
	case idReused:
		return MatchIDReused, nil
	case counterpart != nil:
		return MatchCounterpart, counterpart
	case doubtful:
		return MatchDoubtful, nil
	}
	return MatchNone, nil
}

// isCounterpartOf is true when t is proven to be this transfer.
func (s *StoredTransfer) isCounterpartOf(t Transfer, orderID *uuid.UUID) bool {
	return s.OtherID == "" && s.Unreadable == "" && t.Unreadable == "" &&
		s.Account == t.Account && s.AmountVND == t.AmountVND &&
		s.Reference != "" && s.Reference == t.Reference &&
		sameOrder(s.OrderID, orderID) && apart(s.OccurredAt, t.OccurredAt) <= clockSkew
}

// mayBe is true when t could be this transfer. It cannot when the other source
// has reported this one already: t has another id there, so it is another
// payment. A t that could not be read needs the owner anyway.
func (s *StoredTransfer) mayBe(t Transfer, orderID *uuid.UUID) bool {
	amountUnknown := s.Unreadable != "" && s.AmountVND == 0
	if s.OtherID != "" || t.Unreadable != "" || (s.AmountVND != t.AmountVND && !amountUnknown) {
		return false
	}
	sameReference := s.Reference != "" && s.Reference == t.Reference
	switch {
	case s.OrderID != nil && orderID != nil:
		return *s.OrderID == *orderID && (sameReference || s.Reference == "" || t.Reference == "")
	case s.OrderID == nil && orderID == nil:
		return false // Nothing is credited without an order.
	}
	return sameReference && apart(s.OccurredAt, t.OccurredAt) <= orderDoubt
}

func sameOrder(a, b *uuid.UUID) bool {
	return a == b || (a != nil && b != nil && *a == *b)
}

func apart(a, b time.Time) time.Duration { return a.Sub(b).Abs() }
