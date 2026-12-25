package app

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type memOrders struct{ *memStore }

func (m memOrders) Create(_ context.Context, o domain.Order) error {
	m.orders[o.ID] = o
	return m.mustBeInTx()
}

func (m memOrders) Reusable(_ context.Context, userID uuid.UUID, pack domain.PackID, after time.Time) (domain.Order, bool, error) {
	for _, o := range m.orders {
		if o.UserID != nil && *o.UserID == userID && o.Pack == pack && o.PaidAt == nil && o.CreatedAt.After(after) &&
			!slices.ContainsFunc(m.transfers, func(t memTransfer) bool { return t.OrderID != nil && *t.OrderID == o.ID }) {
			return o, true, nil
		}
	}
	return domain.Order{}, false, m.mustBeInTx()
}

func (m memOrders) CountSince(_ context.Context, userID uuid.UUID, since time.Time) (int, error) {
	n := 0
	for _, o := range m.orders {
		if o.UserID != nil && *o.UserID == userID && !o.CreatedAt.Before(since) {
			n++
		}
	}
	return n, m.mustBeInTx()
}

// received is as the query: the money for the order, and what its buyer got.
func (m *memStore) received(id uuid.UUID) (sum domain.Received) {
	buyer := m.orders[id].UserID
	for _, t := range m.transfers {
		if t.OrderID == nil || *t.OrderID != id {
			continue
		}
		open := m.closed[t.ID] == ""
		if m.closed[t.ID] != domain.TransactionRefunded && m.closed[t.ID] != domain.TransactionDismissed &&
			(!open || t.Reason != domain.AttentionPossibleRepeat) {
			sum.VND += t.AmountVND
		}
		refunded := m.closed[t.ID] == domain.TransactionRefunded
		if refunded {
			sum.RefundedVND += t.AmountVND
		}
		for _, e := range m.entries {
			if e.TransactionID != nil && *e.TransactionID == t.ID && e.Delta > 0 && buyer != nil && e.UserID == *buyer {
				sum.Credits += e.Delta
				if refunded {
					sum.RefundedCredits += e.Delta
				}
			}
		}
	}
	return sum
}

func (m memOrders) Get(_ context.Context, userID, id uuid.UUID) (domain.Order, domain.Received, error) {
	o, ok := m.orders[id]
	if !ok || o.UserID == nil || *o.UserID != userID {
		return domain.Order{}, domain.Received{}, errs.NotFound(domain.CodeOrderNotFound, "none")
	}
	return o, m.received(id), nil
}

func (m memOrders) ByCodes(_ context.Context, codes []string) ([]domain.Order, error) {
	var out []domain.Order
	for _, o := range m.orders {
		if slices.Contains(codes, o.Code) {
			out = append(out, o)
		}
	}
	return out, nil
}

func (m memOrders) MarkPaid(_ context.Context, id uuid.UUID, at time.Time) error {
	o := m.orders[id]
	if o.PaidAt == nil {
		o.PaidAt = &at
	}
	m.orders[id] = o
	return m.mustBeInTx()
}

type memTransfers struct{ *memStore }

// Related gives everything: Compare has to pick.
func (m memTransfers) Related(context.Context, domain.Transfer, *uuid.UUID) ([]domain.StoredTransfer, error) {
	out := make([]domain.StoredTransfer, len(m.transfers))
	for i, t := range m.transfers {
		out[i] = domain.StoredTransfer{RowID: t.ID, OrderID: t.OrderID, OtherID: t.other.ID, OtherReference: t.other.Reference, Transfer: t.Transfer}
	}
	return out, m.mustBeInTx()
}

func (m memTransfers) SetCounterpart(_ context.Context, id uuid.UUID, other domain.Transfer) error {
	m.transfers[m.index(id)].other = other
	return m.mustBeInTx()
}

func (m memTransfers) Add(_ context.Context, t domain.BankTransaction) error {
	time.Sleep(m.addTakes)
	if m.failAdd != nil {
		return m.failAdd
	}
	m.transfers = append(m.transfers, memTransfer{BankTransaction: t})
	return m.mustBeInTx()
}

func (m memTransfers) Decide(_ context.Context, id uuid.UUID, v domain.Verdict) error {
	m.transfers[m.index(id)].Verdict = v
	return m.mustBeInTx()
}

func (m memTransfers) index(id uuid.UUID) int {
	return slices.IndexFunc(m.transfers, func(t memTransfer) bool { return t.ID == id })
}

func (m memTransfers) Unnotified(_ context.Context, limit int) ([]domain.Attention, error) {
	var out []domain.Attention
	for _, t := range m.transfers {
		if t.State() == domain.TransactionAttention && t.notifiedAt == nil && len(out) < limit {
			a := domain.Attention{TransactionID: t.ID, ProviderID: t.Transfer.ID, AmountVND: t.AmountVND, Reason: t.Reason, OccurredAt: t.OccurredAt}
			if t.OrderID != nil {
				a.OrderCode = m.orders[*t.OrderID].Code
			}
			out = append(out, a)
		}
	}
	return out, nil
}

func (m memTransfers) MarkNotified(_ context.Context, id uuid.UUID, at time.Time) error {
	m.transfers[m.index(id)].notifiedAt = &at
	return nil
}

// memOwner is the owner's mailbox.
type memOwner struct {
	disabled bool
	err      error
	// failing makes only the mails about one transfer fail, by ProviderID.
	failing   string
	attention []domain.Attention
	budget    []domain.BudgetAlert
	// onSend sees the context of each mail.
	onSend func(ctx context.Context)
}

func (o *memOwner) Enabled() bool { return !o.disabled }

func (o *memOwner) SendAttention(ctx context.Context, a domain.Attention) error {
	if o.onSend != nil {
		o.onSend(ctx)
	}
	if o.failing != "" && a.ProviderID == o.failing {
		return errors.New("refused")
	}
	if o.err == nil {
		o.attention = append(o.attention, a)
	}
	return o.err
}

func (o *memOwner) SendBudgetAlert(_ context.Context, a domain.BudgetAlert) error {
	if o.err == nil {
		o.budget = append(o.budget, a)
	}
	return o.err
}

// memList is what the payment service would list.
type memList struct {
	transfers []domain.Transfer
	err       error
	gotFrom   time.Time
}

func (l *memList) Since(_ context.Context, from time.Time) ([]domain.Transfer, error) {
	l.gotFrom = from
	return l.transfers, l.err
}

func captureLogs(t *testing.T) *bytes.Buffer {
	t.Helper()
	logs, before := &bytes.Buffer{}, slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(logs, nil)))
	t.Cleanup(func() { slog.SetDefault(before) })
	return logs
}

func containsAll(s string, parts ...string) bool {
	return !slices.ContainsFunc(parts, func(p string) bool { return !strings.Contains(s, p) })
}
