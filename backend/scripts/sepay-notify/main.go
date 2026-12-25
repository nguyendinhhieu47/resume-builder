// Command sepay-notify plays SePay on the developer's own computer: it tells a
// local backend that a bank transfer came in, signed as SePay signs it. No money
// moves. It sends to localhost, 127.0.0.1 and ::1 only, also after a redirect,
// so that nobody credits a purchase on a real server with it.
//
// The secret and the account come from the same settings the backend reads,
// SEPAY_WEBHOOK_SECRET and PAYMENT_ACCOUNT. Examples: docs/05-dev-and-deploy.md.
package main

import (
	"bytes"
	"cmp"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"math/big"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
)

const (
	webhookPath = "/api/v1/billing/webhooks/sepay"
	timeLayout  = "2006-01-02 15:04:05"
	usage       = `usage: go run ./scripts/sepay-notify --amount VND --content TEXT [options]

  --amount VND       how much came in
  --content TEXT     the text of the transfer, with the order code in it
  --url ADDRESS      the backend; default http://localhost:8080
  --id N             SePay's id; default: a new one. The same id is the same transfer
  --reference TEXT   the bank's reference; default: made from the id
  --account NUMBER   where the money went; default: PAYMENT_ACCOUNT
  --at TIME          "2026-12-25 09:05:00" in Vietnam time; default: now
  --out              money that went out instead

SEPAY_WEBHOOK_SECRET must be set as it is for the backend.
`
)

var errNotLocal = errors.New("sepay-notify only sends to this computer: http://localhost, http://127.0.0.1 or http://[::1]")

func main() {
	os.Exit(run(context.Background(), os.Args[1:], os.Getenv, os.Stdout, os.Stderr))
}

// run exits 0 when the backend took the transfer, 1 when it did not, and 2 for
// wrong usage, when nothing was sent.
func run(ctx context.Context, args []string, getenv func(string) string, stdout, stderr io.Writer) int {
	base, secret, body, err := read(args, getenv)
	if errors.Is(err, flag.ErrHelp) {
		_, _ = io.WriteString(stdout, usage)
		return 0
	}
	if err != nil {
		_, _ = fmt.Fprintf(stderr, "sepay-notify: %v\n\n%s", err, usage)
		return 2
	}
	status, answer, err := send(ctx, base+webhookPath, secret, body)
	if err != nil {
		_, _ = fmt.Fprintf(stderr, "sepay-notify: %v\n", err)
		return 1
	}
	_, _ = fmt.Fprintf(stdout, "sent: %s\nanswer: %d %s\n", body, status, strings.TrimSpace(answer))
	if status != http.StatusOK {
		return 1
	}
	return 0
}

// read turns the arguments into the address, the secret and the body to send.
func read(args []string, getenv func(string) string) (base, secret string, body []byte, err error) {
	flags := flag.NewFlagSet("sepay-notify", flag.ContinueOnError)
	flags.SetOutput(io.Discard) // The caller prints the error and the usage.
	amount := flags.Int64("amount", 0, "")
	content := flags.String("content", "", "")
	address := flags.String("url", "http://localhost:8080", "")
	id := flags.Int64("id", 0, "")
	reference := flags.String("reference", "", "")
	account := flags.String("account", "", "")
	at := flags.String("at", "", "")
	out := flags.Bool("out", false, "")
	if err := flags.Parse(args); err != nil {
		return "", "", nil, err
	}
	if flags.NArg() > 0 {
		return "", "", nil, fmt.Errorf("unexpected argument %q", flags.Arg(0))
	}
	if err := localAddress(*address); err != nil {
		return "", "", nil, err
	}
	if secret = strings.TrimSpace(getenv("SEPAY_WEBHOOK_SECRET")); secret == "" {
		return "", "", nil, errors.New("SEPAY_WEBHOOK_SECRET is not set")
	}
	if *account = cmp.Or(*account, strings.ReplaceAll(getenv("PAYMENT_ACCOUNT"), " ", "")); *account == "" {
		return "", "", nil, errors.New("give --account or set PAYMENT_ACCOUNT")
	}
	if *amount <= 0 {
		return "", "", nil, errors.New("--amount must be a whole number above 0")
	}
	if *content == "" {
		return "", "", nil, errors.New("--content is required")
	}
	if *at == "" {
		*at = domain.InVietnam(time.Now()).Format(timeLayout)
	} else if _, err := domain.ParseInVietnam(timeLayout, *at); err != nil {
		return "", "", nil, errors.New(`--at must look like "2026-12-25 09:05:00"`)
	}
	if *id == 0 {
		n, err := rand.Int(rand.Reader, big.NewInt(1<<40))
		if err != nil {
			return "", "", nil, err
		}
		*id = n.Int64() + 1
	}
	direction := "in"
	if *out {
		direction = "out"
	}
	body, err = json.Marshal(map[string]any{
		"id": *id, "gateway": "sepay-notify", "transactionDate": *at, "accountNumber": *account, "subAccount": nil,
		"code": nil, "content": *content, "transferType": direction, "description": *content, "transferAmount": *amount,
		"accumulated": 0, "referenceCode": cmp.Or(*reference, "FT"+strconv.FormatInt(*id, 10)),
	})
	return strings.TrimRight(*address, "/"), secret, body, err
}

// localAddress refuses everything but the three names of this computer.
func localAddress(address string) error {
	u, err := url.Parse(address)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.User != nil {
		return errNotLocal
	}
	switch strings.ToLower(u.Hostname()) {
	case "localhost", "127.0.0.1", "::1":
		return nil
	}
	return errNotLocal
}

// dialLocal looks at the address a name led to, right before connecting.
func dialLocal(_, address string, _ syscall.RawConn) error {
	host, _, err := net.SplitHostPort(address)
	if err != nil || (host != "127.0.0.1" && host != "::1") {
		return errNotLocal
	}
	return nil
}

func send(ctx context.Context, address, secret string, body []byte) (status int, answer string, err error) {
	timestamp := strconv.FormatInt(time.Now().Unix(), 10)
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(timestamp + "."))
	mac.Write(body)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, address, bytes.NewReader(body)) //nolint:gosec // localAddress and dialLocal keep it on this computer
	if err != nil {
		return 0, "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-SePay-Timestamp", timestamp)
	req.Header.Set("X-SePay-Signature", "sha256="+hex.EncodeToString(mac.Sum(nil)))
	client := &http.Client{
		Timeout: 30 * time.Second,
		// A transport of its own, since the default one may use a proxy.
		Transport: &http.Transport{DialContext: (&net.Dialer{Control: dialLocal}).DialContext},
		CheckRedirect: func(next *http.Request, _ []*http.Request) error {
			return localAddress(next.URL.String())
		},
	}
	resp, err := client.Do(req) //nolint:gosec // as above
	if err != nil {
		return 0, "", err
	}
	defer func() { _ = resp.Body.Close() }()
	text, err := io.ReadAll(io.LimitReader(resp.Body, 64<<10))
	return resp.StatusCode, string(text), err
}
