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
	// OtherID and OtherReference are what the other source reported it under
	// too; empty until then. One row stands for one transfer of each source.
	OtherID, OtherReference string
	Transfer
}

// Compare says whether a transfer is stored already. A real payment must not
// vanish and none may count twice, so only a full agreement makes it known, and
// what could be the same is doubtful. With MatchCounterpart comes the row.
//
// Nobody promises that the two sources use the same ids. An equal id therefore
// only counts when everything else agrees too; then it can stand in for a
// reference that the bank does not give.
func Compare(t Transfer, orderID *uuid.UUID, stored []StoredTransfer) (Match, *StoredTransfer) {
	var byID, byReference *StoredTransfer
	idReused, contradicted, doubtful := false, false, false
	for i := range stored {
		s := &stored[i]
		id, reference := s.ID, s.Reference
		if s.Source != t.Source {
			id, reference = s.OtherID, s.OtherReference
		}
		if id == t.ID {
			if s.AmountVND == t.AmountVND && s.Account == t.Account && reference == t.Reference {
				return MatchRepeat, nil
			}
			idReused = true
		}
		// Two ids in one source are two transfers, however alike they are.
		if s.Source == t.Source {
			continue
		}
		agrees, sameID := s.agreesWith(t, orderID), s.ID == t.ID
		switch {
		case agrees && sameID && (s.Reference == t.Reference || s.Reference == "" || t.Reference == ""):
			byID = s
		case agrees && sameID:
			contradicted = true
		case agrees && s.Reference != "" && s.Reference == t.Reference:
			if byReference == nil || apart(s.OccurredAt, t.OccurredAt) < apart(byReference.OccurredAt, t.OccurredAt) {
				byReference = s
			}
		case s.mayBe(t, orderID):
			doubtful = true
		}
	}
	switch {
	case idReused:
		return MatchIDReused, nil
	case byID != nil:
		return MatchCounterpart, byID
	case contradicted:
		return MatchDoubtful, nil
	case byReference != nil:
		return MatchCounterpart, byReference
	case doubtful:
		return MatchDoubtful, nil
	}
	return MatchNone, nil
}

// agreesWith is true when nothing but the id and the reference can tell t from
// this transfer, and the other source has not reported this one yet.
func (s *StoredTransfer) agreesWith(t Transfer, orderID *uuid.UUID) bool {
	return s.OtherID == "" && s.Unreadable == "" && t.Unreadable == "" &&
		s.Account == t.Account && s.AmountVND == t.AmountVND &&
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
		// With nothing but order, account, amount and time in common it is
		// still doubtful. Two reports of one source never get here.
		together := s.Account == t.Account && apart(s.OccurredAt, t.OccurredAt) <= clockSkew
		return *s.OrderID == *orderID && (sameReference || s.Reference == "" || t.Reference == "" || together)
	case s.OrderID == nil && orderID == nil:
		return false // Nothing is credited without an order, so nothing twice.
	}
	return sameReference && apart(s.OccurredAt, t.OccurredAt) <= orderDoubt
}

func sameOrder(a, b *uuid.UUID) bool {
	return a == b || (a != nil && b != nil && *a == *b)
}

func apart(a, b time.Time) time.Duration { return a.Sub(b).Abs() }
