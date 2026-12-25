package app

import (
	"context"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

const (
	// largeGrant is the most that is given without a confirmation, and maxGrant
	// the most that is given at all.
	largeGrant = 1_000
	maxGrant   = 1_000_000
	// giftRepeat is how long the same gift is taken for the same command run
	// twice.
	giftRepeat = 10 * time.Minute
	// maxNote is how many characters a note can have.
	maxNote = 500
)

// AdminDeps are the ports of the owner's commands; all are required.
type AdminDeps struct {
	UoW      uow.UnitOfWork
	Accounts domain.Accounts
	Finder   domain.AccountFinder
	Credits  domain.CreditRepository
	Orders   domain.OrderRepository
	Books    domain.AdminRepository
}

// Admin is what the owner does by hand.
type Admin struct {
	AdminDeps
	now func() time.Time
}

func NewAdmin(deps AdminDeps) *Admin { return &Admin{AdminDeps: deps, now: time.Now} }

// Waiting is a transfer that waits for the owner, with the buyer's address
// when the order has an account.
type Waiting struct {
	domain.Unmatched
	Email string
}

// Grant is credits the owner gives by hand.
type Grant struct {
	Email   string
	Credits int
	Note    string
	// TransactionID is the transfer the credits settle; nil for a gift.
	TransactionID *uuid.UUID
	// Yes confirms what is refused without it.
	Yes bool
}

// Granted is what a grant left behind.
type Granted struct {
	// Before is what the transfer had given already; Balance the paid credits now.
	Before, Balance int
}

// Refunded is what a refund left behind.
type Refunded struct {
	AmountVND int64
	// Granted is what the transfer gave, Taken what could be taken back.
	Granted, Taken int
}

// Unmatched lists the transfers that wait for the owner, newest last.
func (a *Admin) Unmatched(ctx context.Context) ([]Waiting, error) {
	list, err := a.Books.Unmatched(ctx)
	if err != nil {
		return nil, err
	}
	waiting := make([]Waiting, len(list))
	for i, u := range list {
		waiting[i] = Waiting{Unmatched: u}
		if u.UserID == nil {
			continue
		}
		account, err := a.Accounts.Status(ctx, *u.UserID)
		if err != nil {
			return nil, err
		}
		waiting[i].Email = account.Email
	}
	return waiting, nil
}

// Grant gives paid credits to a registered account. With a transfer it settles
// that transfer in the same transaction, so a transfer is settled once. A gift
// that was just made is not made again without Yes, so that two people who run
// the same command give it once.
func (a *Admin) Grant(ctx context.Context, g Grant) (Granted, error) {
	email := strings.ToLower(strings.TrimSpace(g.Email))
	note, err := cleanNote(g.Note)
	switch {
	case !strings.Contains(email, "@"):
		return Granted{}, invalid("A valid email address is required")
	case g.Credits < 1:
		return Granted{}, invalid("The number of credits must be 1 or more")
	case g.Credits > maxGrant:
		return Granted{}, invalid(fmt.Sprintf("No more than %d credits can be given at once", maxGrant))
	case err != nil:
		return Granted{}, err
	case g.Credits > largeGrant && !g.Yes:
		return Granted{}, invalid(fmt.Sprintf("More than %d credits are given only with --yes", largeGrant))
	}
	userID, found, err := a.Finder.ByEmail(ctx, email)
	if err != nil {
		return Granted{}, err
	}
	if !found {
		return Granted{}, noAccount()
	}

	now := a.now()
	var granted Granted
	err = a.UoW.WithinTransaction(ctx, func(txCtx context.Context) error {
		var transfer domain.HeldTransfer
		if g.TransactionID != nil {
			var err error
			if transfer, err = a.open(txCtx, *g.TransactionID); err != nil {
				return err
			}
			if transfer.Credits > 0 && !g.Yes {
				return errs.Conflict(codeAlreadyCredited, fmt.Sprintf("This transfer gave %d credits already; add --yes to give more", transfer.Credits))
			}
		}
		account, err := a.Credits.LockAccount(txCtx, userID)
		if errs.IsKind(err, errs.KindNotFound) {
			return noAccount()
		}
		if err != nil {
			return err
		}
		// Behind the lock, a second run of the command sees what the first did.
		if g.TransactionID == nil && !g.Yes {
			given, err := a.Books.Given(txCtx, userID, g.Credits, note, now.Add(-giftRepeat))
			if err != nil {
				return err
			}
			if given {
				return errs.Conflict(codeGivenJustNow, fmt.Sprintf("These credits were given with this note less than %d minutes ago; add --yes to give them again", int(giftRepeat.Minutes())))
			}
		}
		if transfer.OrderID != nil {
			if err := a.Orders.MarkPaid(txCtx, *transfer.OrderID, now); err != nil {
				return err
			}
		}
		if err := a.Credits.AddEntry(txCtx, domain.Entry{
			UserID: userID, Kind: domain.KindPaid, Delta: g.Credits, Reason: domain.ReasonGrant,
			TransactionID: g.TransactionID, Note: note, At: now,
		}); err != nil {
			return err
		}
		granted = Granted{Before: transfer.Credits, Balance: account.Balance.Paid + g.Credits}
		if g.TransactionID == nil {
			return nil
		}
		return a.Books.Close(txCtx, *g.TransactionID, domain.TransactionSettled, g.Credits, note)
	})
	if err != nil {
		return Granted{}, err
	}
	return granted, nil
}

// Refund marks a transfer as paid back and takes away what it gave, as far as
// the paid credits are still there. The owner sends the money in their bank.
func (a *Admin) Refund(ctx context.Context, transactionID uuid.UUID, note string) (Refunded, error) {
	note, err := cleanNote(note)
	if err != nil {
		return Refunded{}, err
	}
	now := a.now()
	var refunded Refunded
	err = a.UoW.WithinTransaction(ctx, func(txCtx context.Context) error {
		transfer, err := a.open(txCtx, transactionID)
		if err != nil {
			return err
		}
		refunded = Refunded{AmountVND: transfer.AmountVND, Granted: transfer.Credits}
		recipients, err := a.Books.Recipients(txCtx, transactionID)
		if err != nil {
			return err
		}
		for _, r := range recipients {
			account, err := a.Credits.LockAccount(txCtx, r.UserID)
			if errs.IsKind(err, errs.KindNotFound) {
				continue // Deleted meanwhile, with its credits.
			}
			if err != nil {
				return err
			}
			take := min(r.Credits, account.Balance.Paid)
			if take == 0 {
				continue
			}
			if err := a.Credits.AddEntry(txCtx, domain.Entry{
				UserID: r.UserID, Kind: domain.KindPaid, Delta: -take, Reason: domain.ReasonRefund,
				OrderID: transfer.OrderID, TransactionID: &transactionID, Note: note, At: now,
			}); err != nil {
				return err
			}
			refunded.Taken += take
		}
		return a.Books.Close(txCtx, transactionID, domain.TransactionRefunded, 0, note)
	})
	if err != nil {
		return Refunded{}, err
	}
	return refunded, nil
}

// open locks a transfer that the owner has not closed yet.
func (a *Admin) open(ctx context.Context, id uuid.UUID) (domain.HeldTransfer, error) {
	transfer, err := a.Books.Hold(ctx, id)
	if err != nil {
		return domain.HeldTransfer{}, err
	}
	switch transfer.State {
	case domain.TransactionSettled:
		return transfer, errs.Conflict(codeClosed, "This transfer is settled already")
	case domain.TransactionRefunded:
		return transfer, errs.Conflict(codeClosed, "This transfer is refunded already")
	}
	return transfer, nil
}

// Report sums up one Vietnam month, written as YYYY-MM; empty is this month.
func (a *Admin) Report(ctx context.Context, month string) (domain.MonthReport, error) {
	of := domain.MonthOf(a.now())
	if month != "" {
		var err error
		if of, err = time.Parse("2006-01", month); err != nil {
			return domain.MonthReport{}, invalid("The month must be written as YYYY-MM")
		}
	}
	from, err := domain.ParseInVietnam(time.DateOnly, of.Format(time.DateOnly))
	if err != nil {
		return domain.MonthReport{}, err
	}
	report, err := a.Books.Report(ctx, of, from, domain.NextMonth(from))
	if err != nil {
		return domain.MonthReport{}, err
	}
	report.Month = of
	if spent := int64(report.UsedFree + report.UsedPaid); spent > 0 {
		report.AverageCostMicros = report.CreditCostMicros / spent
	}
	return report, nil
}

const (
	codeInvalid         = "INVALID_INPUT"
	codeAccountNotFound = "ACCOUNT_NOT_FOUND"
	codeAlreadyCredited = "ALREADY_CREDITED"
	codeGivenJustNow    = "GIVEN_JUST_NOW"
	codeClosed          = "TRANSFER_CLOSED"
)

func invalid(message string) *errs.Error { return errs.Validation(codeInvalid, message) }

func noAccount() *errs.Error {
	return errs.NotFound(codeAccountNotFound, "There is no registered account with this email address")
}

// cleanNote refuses a missing note and what cannot be stored.
func cleanNote(note string) (string, error) {
	note = strings.TrimSpace(note)
	switch {
	case note == "":
		return "", invalid("A note is required")
	case !utf8.ValidString(note) || strings.ContainsRune(note, 0) || utf8.RuneCountInString(note) > maxNote:
		return "", invalid(fmt.Sprintf("The note must be plain text of at most %d characters", maxNote))
	}
	return note, nil
}
