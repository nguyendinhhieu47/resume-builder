//go:build integration

package app

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
)

const (
	webhookPath = billingAPI + "/webhooks/sepay"
	jobPath     = "/api/v1/internal/jobs/maintenance"
	cronSecret  = "0123456789abcdef-cron"
)

func paymentEnv(t *testing.T) {
	t.Helper()
	for name, value := range map[string]string{
		"GEMINI_API_KEY": "owner-key", "SUPPORT_EMAIL": "help@ezcv.test", "CRON_SECRET": cronSecret,
		"SEPAY_WEBHOOK_SECRET": "whsec", "PAYMENT_BANK": "MBBank", "PAYMENT_ACCOUNT": "0123456789", "PAYMENT_HOLDER": "NGUYEN VAN A",
	} {
		t.Setenv(name, value)
	}
}

func transferBody(id int, amount int64, content string) string {
	body, _ := json.Marshal(map[string]any{
		"id": id, "gateway": "MBBank", "transactionDate": time.Now().UTC().Add(7 * time.Hour).Format("2006-01-02 15:04:05"),
		"accountNumber": "0123456789", "subAccount": nil, "code": nil, "content": content, "transferType": "in",
		"description": content, "transferAmount": amount, "accumulated": 0, "referenceCode": fmt.Sprintf("FT%d", id),
	})
	return string(body)
}

func signature(secret, body string) []string {
	timestamp := strconv.FormatInt(time.Now().Unix(), 10)
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(timestamp + "." + body))
	return []string{"X-SePay-Timestamp", timestamp, "X-SePay-Signature", "sha256=" + hex.EncodeToString(mac.Sum(nil))}
}

func buyer(t *testing.T, c apiClient, pool *pgxpool.Pool, email string) string {
	t.Helper()
	token, id := signUp(t, c, email)
	confirm(t, pool, id)
	return token
}

func TestRouter_BuyCredits(t *testing.T) {
	paymentEnv(t)
	t.Setenv("PAYMENT_BANK", "VietinBank")
	t.Setenv("EMAIL_DRIVER", "")
	t.Setenv("EMAIL_FROM", "")
	pool := pgtest.New(t)
	logs := &bytes.Buffer{}
	logger := slog.New(slog.NewTextHandler(logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
	c := apiClient{t: t, router: newTestRouter(t, testConfig(t, pool.Config().ConnString(), false), logger, pool)}

	shop := c.call(http.MethodGet, billingAPI+"/packs", "", "", http.StatusOK)
	if packs, _ := shop["packs"].([]any); shop["selling"] != true || len(packs) != 3 || shop["supportEmail"] != "help@ezcv.test" {
		t.Fatalf("packs = %v", shop)
	}
	c.call(http.MethodPost, billingAPI+"/orders", "", `{"pack":"small"}`, http.StatusUnauthorized)
	guest, _ := c.call(http.MethodPost, authAPI+"/guest", "", "", http.StatusCreated)["accessToken"].(string)
	if got := c.call(http.MethodPost, billingAPI+"/orders", guest, `{"pack":"small"}`, http.StatusForbidden); got["code"] != "REGISTRATION_REQUIRED" {
		t.Fatalf("guest = %v", got)
	}

	token := buyer(t, c, pool, "an@example.com")
	order := c.call(http.MethodPost, billingAPI+"/orders", token, `{"pack":"small"}`, http.StatusCreated)
	again := c.call(http.MethodPost, billingAPI+"/orders", token, `{"pack":"small"}`, http.StatusOK)
	if order["state"] != "waiting" || again["id"] != order["id"] {
		t.Fatalf("orders = %v, %v", order, again)
	}
	orderPath := fmt.Sprintf("%s/orders/%v", billingAPI, order["id"])
	c.call(http.MethodGet, orderPath, buyer(t, c, pool, "other@example.com"), "", http.StatusNotFound)

	// SePay has no session; a browser's origin check must not stand in its way.
	code, _ := order["code"].(string)
	body := transferBody(7, 25_000, "NGUYEN VAN B "+strings.ToLower(code[:6])+" "+code[6:]+" ck")
	c.call(http.MethodPost, webhookPath, "", body, http.StatusUnauthorized)
	c.call(http.MethodPost, webhookPath, "", body, http.StatusUnauthorized, signature("wrong", body)...)
	for range 40 {
		if got := c.call(http.MethodPost, webhookPath, "", body, http.StatusOK, append(signature("whsec", body), "Origin", "https://evil.example")...); len(got) != 1 || got["success"] != true {
			t.Fatalf("answer = %v", got)
		}
	}
	paid := c.call(http.MethodGet, orderPath, token, "", http.StatusOK)
	if paid["state"] != "paid" || paid["receivedVnd"] != 25_000.0 || paid["creditsGranted"] != 30.0 {
		t.Fatalf("order = %v", paid)
	}
	if got := c.call(http.MethodGet, billingAPI+"/credits", token, "", http.StatusOK); got["paid"] != 30.0 || got["free"] != 3.0 {
		t.Fatalf("credits = %v", got)
	}
	items, _ := c.call(http.MethodGet, billingAPI+"/history", token, "", http.StatusOK)["items"].([]any)
	if len(items) != 2 || !strings.Contains(fmt.Sprint(items), "purchase") || !strings.Contains(fmt.Sprint(items), "small") {
		t.Fatalf("history = %v", items)
	}

	// Without a code: accepted, and the owner is told, but not what it said.
	body = transferBody(8, 40_000, "chuyen tien mung cuoi")
	c.call(http.MethodPost, webhookPath, "", body, http.StatusOK, signature("whsec", body)...)
	var notified int
	if err := pool.QueryRow(t.Context(), `SELECT count(*) FROM bank_transactions WHERE state = 'attention' AND attention_notified_at IS NOT NULL`).Scan(&notified); err != nil || notified != 1 {
		t.Fatalf("%d mails, %v", notified, err)
	}
	// Signed but not readable: stored for the owner, so SePay need not repeat it.
	body = strings.Replace(transferBody(9, 40_000, "chuyen tien mung cuoi"), "40000", `"?"`, 1)
	for range 2 {
		c.call(http.MethodPost, webhookPath, "", body, http.StatusOK, signature("whsec", body)...)
	}
	if err := pool.QueryRow(t.Context(), `SELECT count(*) FROM bank_transactions WHERE provider_tx_id = '9' AND attention_reason = 'unreadable' AND attention_notified_at IS NOT NULL`).Scan(&notified); err != nil || notified != 1 {
		t.Fatalf("%d unreadable, %v", notified, err)
	}
	all := logs.String()
	if !strings.Contains(all, "SEVQR") {
		t.Error("no warning about VietinBank")
	}
	if !strings.Contains(all, "route="+webhookPath) || !strings.Contains(all, "40.000đ") {
		t.Error("the request and the development mail should be logged")
	}
	for _, private := range []string{"NGUYEN VAN B", "mung cuoi", "whsec"} {
		if strings.Contains(all, private) {
			t.Errorf("the log contains %q", private)
		}
	}

	// What the webhook refuses is refused before it is read.
	big := strings.Repeat("x", 64<<10+1)
	c.call(http.MethodPost, webhookPath, "", big, http.StatusBadRequest, signature("whsec", big)...)
}

func TestRouter_NothingToBuyWithoutPaymentSettings(t *testing.T) {
	paymentEnv(t)
	for _, name := range []string{"SEPAY_WEBHOOK_SECRET", "PAYMENT_BANK", "PAYMENT_ACCOUNT", "PAYMENT_HOLDER"} {
		t.Setenv(name, "")
	}
	c, pool := newAPIClient(t)
	body := transferBody(7, 25_000, "x")
	if got := c.call(http.MethodPost, webhookPath, "", body, http.StatusNotFound, signature("", body)...); got["code"] != "NOT_FOUND" {
		t.Fatalf("webhook = %v", got)
	}
	if got := c.call(http.MethodGet, billingAPI+"/packs", "", "", http.StatusOK); got["selling"] != false || got["resumesAt"] != nil {
		t.Fatalf("packs = %v", got)
	}
	if got := c.call(http.MethodPost, billingAPI+"/orders", buyer(t, c, pool, "an@example.com"), `{"pack":"small"}`, http.StatusServiceUnavailable); got["code"] != "SALES_CLOSED" {
		t.Fatalf("order = %v", got)
	}
}

func TestRouter_MaintenanceLooksAfterCredits(t *testing.T) {
	paymentEnv(t)
	t.Setenv("SEPAY_API_TOKEN", "api-token")
	rows := []any{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer api-token" || r.URL.Path != "/userapi/transactions/list" {
			t.Errorf("asked %s", r.URL.Path)
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"status": 200, "transactions": rows})
	}))
	t.Cleanup(srv.Close)
	target, _ := url.Parse(srv.URL)
	real := http.DefaultTransport
	http.DefaultTransport = roundTripper(func(r *http.Request) (*http.Response, error) {
		if r.URL.Hostname() != "my.sepay.vn" {
			return nil, errors.New("no other service in tests")
		}
		r = r.Clone(r.Context())
		r.URL.Scheme, r.URL.Host = target.Scheme, target.Host
		return real.RoundTrip(r)
	})
	t.Cleanup(func() { http.DefaultTransport = real })

	c, pool := newAPIClient(t)
	token := buyer(t, c, pool, "an@example.com")
	order := c.call(http.MethodPost, billingAPI+"/orders", token, `{"pack":"medium"}`, http.StatusCreated)
	c.call(http.MethodGet, billingAPI+"/credits", token, "", http.StatusOK)
	if _, err := pool.Exec(t.Context(), `INSERT INTO ai_requests (id, user_id, feature, kind, state, month, model, created_at)
		SELECT gen_random_uuid(), id, 'chat', 'free', 'held', '2026-12-01', 'm', now() - interval '1 hour' FROM users WHERE email = 'an@example.com'`); err != nil {
		t.Fatal(err)
	}
	row := func(id, amount string, content any) map[string]any {
		return map[string]any{"id": id, "account_number": "0123456789", "sub_account": nil, "transaction_date": time.Now().UTC().Add(7 * time.Hour).Format("2006-01-02 15:04:05"),
			"amount_in": amount, "amount_out": "0.00", "transaction_content": content, "reference_number": "FT" + id, "code": nil}
	}
	rows = append(rows, row("1", "59000.00", order["code"]), row("2", "5000.00", "?"))
	run := func(want int) map[string]any {
		t.Helper()
		return c.call(http.MethodPost, jobPath, cronSecret, "", want)
	}
	if got := run(http.StatusOK); got["staleHoldsReturned"] != 1.0 || got["transfersRecovered"] != 2.0 || got["attentionMailsSent"] != 1.0 {
		t.Fatalf("report = %v", got)
	}
	if got := c.call(http.MethodGet, billingAPI+"/credits", token, "", http.StatusOK); got["paid"] != 80.0 {
		t.Fatalf("credits = %v", got)
	}
	if got := run(http.StatusOK); got["staleHoldsReturned"] != 0.0 || got["transfersRecovered"] != 0.0 || got["attentionMailsSent"] != 0.0 {
		t.Fatalf("second report = %v", got)
	}
	// A row that cannot be read is no silent success, and the others count.
	rows = append(rows, map[string]any{"id": "4"}, row("3", "59000.00", order["code"]))
	run(http.StatusInternalServerError)
	if got := c.call(http.MethodGet, billingAPI+"/credits", token, "", http.StatusOK); got["paid"] != 160.0 {
		t.Fatalf("credits = %v", got)
	}
}
