package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"strconv"
	"strings"
	"unicode"

	"github.com/google/uuid"

	billingapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/app"
	billingdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/config"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/wiring/app"
)

const ownerUsage = `usage: ezcv credits <command>

commands:
  unmatched
      list the transfers that need your attention, newest last
  grant --email ADDRESS --credits N --note TEXT [--transaction ID] [--yes]
      give paid credits; with --transaction they settle that transfer.
      --yes is needed for more than 1000 credits, for a transfer that gave
      credits already, and to repeat a gift that was just made
  refund --transaction ID --note TEXT
      mark a transfer as paid back and take its unspent credits away; you send
      the money in your bank
  report [--month YYYY-MM]
      money, credits and AI cost of a month in Vietnam time; default: this one
`

// creditsAction is a command whose arguments are in order.
type creditsAction func(ctx context.Context, admin *billingapp.Admin, stdout io.Writer) error

// runCredits runs the owner's commands for prepaid AI credits. Like migrate it
// loads only the database settings. It exits 2 for wrong usage and refused
// input, 1 when something failed, 0 otherwise.
func runCredits(ctx context.Context, args []string, stdout, stderr io.Writer) int {
	if len(args) < 1 {
		_, _ = io.WriteString(stderr, ownerUsage)
		return 2
	}
	name, rest := args[0], args[1:]
	command := "credits " + name
	action, err := parseCredits(name, rest)
	if err != nil {
		writeError(stderr, command, err)
		_, _ = io.WriteString(stderr, ownerUsage)
		return 2
	}

	cfg, err := config.LoadDatabase()
	if err != nil {
		writeError(stderr, command, err)
		return 1
	}
	pool, err := postgres.ConnectWithRetry(ctx, cfg.MigrationDatabaseURL(), 0, postgres.PoolOptions{MaxConns: 2})
	if err != nil {
		writeError(stderr, command, err)
		return 1
	}
	defer pool.Close()

	if err := action(ctx, app.NewBillingAdmin(pool), stdout); err != nil {
		if e, ok := errs.As(err); ok && (e.Kind == errs.KindValidation || e.Kind == errs.KindNotFound || e.Kind == errs.KindConflict) {
			writeError(stderr, command, errors.New(e.Message))
			return 2
		}
		writeError(stderr, command, err)
		return 1
	}
	return 0
}

// parseCredits reads the arguments of one command. An error is wrong usage.
func parseCredits(command string, args []string) (creditsAction, error) {
	flags := flag.NewFlagSet(command, flag.ContinueOnError)
	flags.SetOutput(io.Discard) // The caller prints the error and the usage.
	given := map[string]bool{}
	parse := func(required ...string) error {
		if err := flags.Parse(args); err != nil {
			return err
		}
		if flags.NArg() > 0 {
			return fmt.Errorf("unexpected argument %q", flags.Arg(0))
		}
		flags.Visit(func(f *flag.Flag) { given[f.Name] = true })
		for _, name := range required {
			if !given[name] {
				return fmt.Errorf("--%s is required", name)
			}
		}
		return nil
	}

	switch command {
	case "unmatched":
		return printUnmatched, parse()
	case "grant":
		var g billingapp.Grant
		flags.StringVar(&g.Email, "email", "", "")
		// Not flags.Int, which reads 010 as eight.
		credits := flags.String("credits", "", "")
		flags.StringVar(&g.Note, "note", "", "")
		transaction := flags.String("transaction", "", "")
		flags.BoolVar(&g.Yes, "yes", false, "")
		if err := parse("email", "credits", "note"); err != nil {
			return nil, err
		}
		n, err := strconv.Atoi(*credits)
		if err != nil {
			return nil, fmt.Errorf("--credits must be a whole number, not %q", *credits)
		}
		g.Credits = n
		// Given but empty is a mistake, not a gift.
		if given["transaction"] {
			id, err := transactionID(*transaction)
			if err != nil {
				return nil, err
			}
			g.TransactionID = &id
		}
		return func(ctx context.Context, admin *billingapp.Admin, stdout io.Writer) error {
			return grant(ctx, admin, g, stdout)
		}, nil
	case "refund":
		transaction := flags.String("transaction", "", "")
		note := flags.String("note", "", "")
		if err := parse("transaction", "note"); err != nil {
			return nil, err
		}
		id, err := transactionID(*transaction)
		if err != nil {
			return nil, err
		}
		return func(ctx context.Context, admin *billingapp.Admin, stdout io.Writer) error {
			return refund(ctx, admin, id, *note, stdout)
		}, nil
	case "report":
		month := flags.String("month", "", "")
		if err := parse(); err != nil {
			return nil, err
		}
		if given["month"] && *month == "" {
			return nil, errors.New("--month must be written as YYYY-MM")
		}
		return func(ctx context.Context, admin *billingapp.Admin, stdout io.Writer) error {
			return report(ctx, admin, *month, stdout)
		}, nil
	}
	return nil, errors.New("unknown command")
}

func transactionID(text string) (uuid.UUID, error) {
	id, err := uuid.Parse(text)
	if err != nil {
		return uuid.Nil, fmt.Errorf("--transaction: %q is not an id; `ezcv credits unmatched` and the mail show it", text)
	}
	return id, nil
}

var reasonTexts = map[billingdomain.AttentionReason]string{
	billingdomain.AttentionShort:          "less than the price",
	billingdomain.AttentionExcess:         "more than the price; the pack was credited",
	billingdomain.AttentionNoOrder:        "no known order code",
	billingdomain.AttentionOldOrder:       "the order is older than 30 days",
	billingdomain.AttentionAccountDeleted: "the account of the order is deleted",
	billingdomain.AttentionOtherAccount:   "it went to another bank account",
	billingdomain.AttentionPossibleRepeat: "it may be a transfer that is stored already; check your bank statement",
	billingdomain.AttentionIDReused:       "SePay used its id for another transfer too",
	billingdomain.AttentionUnreadable:     "SePay's report could not be read; check your bank statement",
}

func printUnmatched(ctx context.Context, admin *billingapp.Admin, stdout io.Writer) error {
	list, err := admin.Unmatched(ctx)
	if err != nil {
		return err
	}
	if len(list) == 0 {
		_, _ = fmt.Fprintln(stdout, "No transfer needs your attention.")
		return nil
	}
	_, _ = fmt.Fprintf(stdout, "%s your attention, newest last. Times are Vietnam time.\n",
		plural(len(list), "transfer needs", "transfers need"))
	line := func(name, value string) { _, _ = fmt.Fprintf(stdout, "  %-9s%s\n", name+":", value) }
	for _, t := range list {
		_, _ = fmt.Fprintf(stdout, "\nid: %s\n", t.ID)
		line("time", billingdomain.InVietnam(t.OccurredAt).Format("2006-01-02 15:04"))
		amount := vnd(t.AmountVND)
		if t.AmountVND == 0 {
			amount = "unknown"
		}
		line("amount", amount)
		reason, ok := reasonTexts[t.Reason]
		if !ok {
			reason = string(t.Reason)
		}
		line("reason", reason)
		order := "none"
		if t.OrderCode != "" {
			order = t.OrderCode
			if t.OtherCredits > 0 {
				order += fmt.Sprintf(" (its other transfers gave %d credits)", t.OtherCredits)
			}
		}
		line("order", order)
		if t.Email != "" {
			line("buyer", oneLine(t.Email))
		}
		line("credits", fmt.Sprintf("%d granted", t.Credits))
		line("content", oneLine(t.Content))
	}
	return nil
}

func grant(ctx context.Context, admin *billingapp.Admin, g billingapp.Grant, stdout io.Writer) error {
	done, err := admin.Grant(ctx, g)
	if err != nil {
		return err
	}
	_, _ = fmt.Fprintf(stdout, "Gave %d credits to %s; they have %d paid credits now.\n",
		g.Credits, oneLine(strings.ToLower(strings.TrimSpace(g.Email))), done.Balance)
	if g.TransactionID != nil {
		_, _ = fmt.Fprintf(stdout, "Transfer %s is settled; it gave %d credits in all.\n", *g.TransactionID, done.Before+g.Credits)
	}
	return nil
}

func refund(ctx context.Context, admin *billingapp.Admin, id uuid.UUID, note string, stdout io.Writer) error {
	done, err := admin.Refund(ctx, id, note)
	if err != nil {
		return err
	}
	_, _ = fmt.Fprintf(stdout, "Transfer %s is marked refunded. Took back %d of the %d credits it gave.\n", id, done.Taken, done.Granted)
	amount := vnd(done.AmountVND)
	if done.AmountVND == 0 {
		amount = "the money"
	}
	_, _ = fmt.Fprintf(stdout, "Now send %s back in your bank: EzCV sends no money.\n", amount)
	return nil
}

func report(ctx context.Context, admin *billingapp.Admin, month string, stdout io.Writer) error {
	r, err := admin.Report(ctx, month)
	if err != nil {
		return err
	}
	line := func(name, value string) { _, _ = fmt.Fprintf(stdout, "%-27s%s\n", name+":", value) }
	money := func(amount int64, count int) string {
		return fmt.Sprintf("%s (%s)", vnd(amount), plural(count, "transfer", "transfers"))
	}
	line("month", r.Month.Format("2006-01")+" (Vietnam time)")
	line("received", money(r.ReceivedVND, r.Received))
	line("refunded", money(r.RefundedVND, r.Refunded))
	line("possible repeats", money(r.DoubtfulVND, r.Doubtful)+", not in received")
	line("credits sold", strconv.Itoa(r.Sold))
	line("credits used", fmt.Sprintf("%d (free %d, paid %d)", r.UsedFree+r.UsedPaid, r.UsedFree, r.UsedPaid))
	line("credits returned", strconv.Itoa(r.Returned))
	line("AI cost", usd(r.CostMicros, 4))
	line("average per spent credit", usd(r.AverageCostMicros, 6))
	return nil
}

func plural(n int, one, many string) string {
	if n == 1 {
		return "1 " + one
	}
	return strconv.Itoa(n) + " " + many
}

// vnd writes 1025000 as "1,025,000 VND".
func vnd(amount int64) string {
	s := strconv.FormatInt(amount, 10)
	for i := len(s) - 3; i > 0; i -= 3 {
		s = s[:i] + "," + s[i:]
	}
	return s + " VND"
}

func usd(micros int64, decimals int) string {
	return strconv.FormatFloat(float64(micros)/1_000_000, 'f', decimals, 64) + " USD"
}

// oneLine shows text that somebody else wrote without letting it move the
// cursor, recolour or reorder the terminal.
func oneLine(text string) string {
	return strings.Map(func(r rune) rune {
		if !unicode.IsPrint(r) {
			return ' '
		}
		return r
	}, text)
}
