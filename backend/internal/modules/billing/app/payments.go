package app

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const (
	// answerTimeout is how long after a transfer came in its mail is given up
	// for now: the payment service waits for the answer.
	answerTimeout = 5 * time.Second
	// mailTimeout leaves time to write down that the mail was sent.
	mailTimeout = 4 * time.Second
	// mailBatch is how many mails about transfers one run sends, and
	// mailRunTimeout how long it tries: what comes after it needs time too.
	mailBatch      = 50
	mailRunTimeout = 20 * time.Second
	// maxLabel is how many characters of an account or a reference are kept.
	maxLabel = 200
)

// HandleTransfer takes in one reported transfer, by the rules in domain.Judge.
// Every incoming one is credited once, or stored for the owner to look at, or
// proven to be one that is stored. Ignored are only outgoing transfers and those
// to another account that name no order: that is a success too. An error means that nothing
// was stored and the report should be repeated. The owner is mailed at once
// when the transfer needs attention; if that fails, NotifyAttention does it.
func (s *Service) HandleTransfer(ctx context.Context, t domain.Transfer) error {
	giveUp := time.Now().Add(answerTimeout)
	attention, _, err := s.receive(ctx, t)
	if err != nil || attention == nil || !s.Owner.Enabled() {
		return err
	}
	mailCtx, cancel := context.WithDeadline(context.WithoutCancel(ctx), giveUp)
	defer cancel()
	if err := s.notify(mailCtx, *attention); err != nil {
		slog.WarnContext(ctx, "mail about a transfer failed; maintenance sends it", "transactionId", attention.TransactionID, "err", err)
	}
	return nil
}

// receive stores a transfer and credits what it pays for. It returns what the
// owner should know, if anything, and whether the transfer was new.
func (s *Service) receive(ctx context.Context, t domain.Transfer) (*domain.Attention, bool, error) {
	if !bringsMoney(t) {
		return nil, false, nil
	}
	now := s.now()
	t.Content, t.Reference = cleanText(t.Content), cleanLabel(t.Reference)
	ours := s.isOurs(t)
	if ours {
		// One name for the account, whichever of its two numbers a report uses.
		t.Account = s.settings.Payment.Number
	}
	t.Account = cleanLabel(t.Account)
	if t.OccurredAt.IsZero() {
		t.OccurredAt = now
	}

	row := domain.BankTransaction{ID: uuid.New(), Transfer: t, CreatedAt: now}
	var order *domain.Order
	var match domain.Match
	var isNew bool
	err := s.UoW.WithinTransaction(ctx, func(txCtx context.Context) error {
		var err error
		if order, err = s.orderIn(txCtx, t.Content); err != nil {
			return err
		}
		if order == nil && !ours {
			return nil
		}
		if order != nil {
			row.OrderID = &order.ID
		}
		related, err := s.Transactions.Related(txCtx, t, row.OrderID)
		if err != nil {
			return err
		}
		var known *domain.StoredTransfer
		switch match, known = domain.Compare(t, row.OrderID, related); match {
		case domain.MatchRepeat:
			return nil
		case domain.MatchCounterpart:
			return s.Transactions.SetCounterpart(txCtx, known.RowID, t)
		}
		isNew = true
		if err := s.Transactions.Add(txCtx, row); err != nil {
			return err
		}
		if order != nil && order.UserID != nil {
			// From here on the account cannot be deleted; before, it may have been.
			_, err := s.Credits.LockAccount(txCtx, *order.UserID)
			if errs.IsKind(err, errs.KindNotFound) {
				order.UserID = nil
			} else if err != nil {
				return err
			}
		}
		row.Verdict = domain.Judge(order, t, ours, match)
		if row.Credits > 0 {
			if err := s.Orders.MarkPaid(txCtx, order.ID, now); err != nil {
				return err
			}
			if err := s.Credits.AddEntry(txCtx, domain.Entry{
				UserID: *order.UserID, Kind: domain.KindPaid, Delta: row.Credits, Reason: domain.ReasonPurchase,
				OrderID: &order.ID, TransactionID: &row.ID, At: now,
			}); err != nil {
				return err
			}
		}
		return s.Transactions.Decide(txCtx, row.ID, row.Verdict)
	})
	if err != nil || !isNew {
		return nil, false, err
	}
	if row.State() != domain.TransactionAttention {
		return nil, true, nil
	}
	// Two that should never happen: the payment service has changed something.
	if t.Unreadable != "" {
		slog.ErrorContext(ctx, "a reported transfer could not be read", "transactionId", row.ID, "fields", t.Unreadable)
	}
	if match == domain.MatchIDReused {
		slog.ErrorContext(ctx, "the payment service used one id for two transfers", "transactionId", row.ID, "providerId", t.ID)
	}
	slog.WarnContext(ctx, "a transfer needs attention", "transactionId", row.ID, "reason", row.Reason)
	attention := domain.Attention{
		TransactionID: row.ID, ProviderID: t.ID, AmountVND: t.AmountVND, Reason: row.Reason, OccurredAt: t.OccurredAt,
	}
	if order != nil {
		attention.OrderCode = order.Code
	}
	return &attention, true, nil
}

// bringsMoney is true when in doubt.
func bringsMoney(t domain.Transfer) bool {
	return t.Incoming && (t.AmountVND > 0 || t.Unreadable != "")
}

// isOurs is true when in doubt.
func (s *Service) isOurs(t domain.Transfer) bool {
	return t.Account == "" || s.settings.Payment.Receives(t)
}

// orderIn finds the order a transfer names; of several known codes the first.
func (s *Service) orderIn(ctx context.Context, content string) (*domain.Order, error) {
	codes := domain.FindOrderCodes(content)
	if len(codes) == 0 {
		return nil, nil
	}
	orders, err := s.Orders.ByCodes(ctx, codes)
	if err != nil {
		return nil, err
	}
	for _, code := range codes {
		if i := slices.IndexFunc(orders, func(o domain.Order) bool { return o.Code == code }); i >= 0 {
			return &orders[i], nil
		}
	}
	return nil, nil
}

// cleanText removes what Postgres cannot store: a transfer must not be refused
// for ever because of one character.
func cleanText(text string) string {
	return strings.ReplaceAll(strings.ToValidUTF8(text, ""), "\x00", "")
}

// cleanLabel is cleanText for a short value that is compared and indexed.
func cleanLabel(text string) string {
	text = strings.TrimSpace(cleanText(text))
	if runes := []rune(text); len(runes) > maxLabel {
		return string(runes[:maxLabel])
	}
	return text
}

// NotifyAttention mails the owner about the transfers no mail was sent for and
// says how many. One that fails does not keep back the others, and is tried
// again by the next run.
func (s *Service) NotifyAttention(ctx context.Context) (int, error) {
	if !s.Owner.Enabled() {
		return 0, nil
	}
	waiting, err := s.Transactions.Unnotified(ctx, mailBatch)
	if err != nil {
		return 0, err
	}
	ctx, cancel := context.WithTimeout(ctx, mailRunTimeout)
	defer cancel()
	sent := 0
	var failures []error
	for _, attention := range waiting {
		if ctx.Err() != nil {
			failures = append(failures, fmt.Errorf("out of time with mails left: %w", ctx.Err()))
			break
		}
		if err := s.notify(ctx, attention); err != nil {
			failures = append(failures, err)
		} else {
			sent++
		}
	}
	return sent, errors.Join(failures...)
}

func (s *Service) notify(ctx context.Context, a domain.Attention) error {
	sendCtx, cancel := context.WithTimeout(ctx, mailTimeout)
	defer cancel()
	if err := s.Owner.SendAttention(sendCtx, a); err != nil {
		return err
	}
	// If this fails the mail comes twice, which is better than never.
	return s.Transactions.MarkNotified(ctx, a.TransactionID, s.now())
}
