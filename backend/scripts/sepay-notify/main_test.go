package main

import (
	"bytes"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/infra/sepay"
)

const secret = "made-up-secret"

func settings(name string) string {
	return map[string]string{"SEPAY_WEBHOOK_SECRET": secret, "PAYMENT_ACCOUNT": "0123456789"}[name]
}

func notify(t *testing.T, env func(string) string, args ...string) (code int, output string) {
	t.Helper()
	var out bytes.Buffer
	code = run(t.Context(), args, env, &out, &out)
	if strings.Contains(out.String(), secret) {
		t.Error("the output holds the secret")
	}
	return code, out.String()
}

// The backend itself has to accept and understand what is sent.
func TestNotify_IsReadByTheBackend(t *testing.T) {
	var got domain.Transfer
	var readErr error
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.Path != "/api/v1/billing/webhooks/sepay" {
			t.Errorf("%s %s", r.Method, r.URL.Path)
		}
		body, _ := io.ReadAll(r.Body)
		got, readErr = sepay.NewWebhook(secret).Read(r.Header, body)
		_, _ = io.WriteString(w, `{"success":true}`)
	}))
	defer srv.Close()

	code, out := notify(t, settings, "--url", srv.URL, "--amount", "25000", "--content", "CT DEN ezcv7k2m 9pqr", "--id", "42",
		"--reference", "FT42", "--at", "2026-12-25 09:05:00")
	if code != 0 || readErr != nil || !strings.Contains(out, "200") {
		t.Fatalf("exit %d, %v: %s", code, readErr, out)
	}
	at := time.Date(2026, 12, 25, 2, 5, 0, 0, time.UTC)
	if got.ID != "42" || got.AmountVND != 25_000 || got.Content != "CT DEN ezcv7k2m 9pqr" || got.Reference != "FT42" ||
		got.Account != "0123456789" || !got.Incoming || got.Unreadable != "" || !got.OccurredAt.Equal(at) {
		t.Fatalf("read as %+v", got)
	}

	// Each transfer is another one unless --id says otherwise.
	seen := map[string]bool{}
	for range 3 {
		if code, out := notify(t, settings, "--url", srv.URL, "--amount", "1", "--content", "x"); code != 0 {
			t.Fatal(out)
		}
		if got.Unreadable != "" || seen[got.ID] {
			t.Fatalf("id %q, unreadable %q", got.ID, got.Unreadable)
		}
		seen[got.ID] = true
	}
}

func TestNotify_RefusedAnswerIsAFailure(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
	}))
	defer srv.Close()
	if code, out := notify(t, settings, "--url", srv.URL, "--amount", "1", "--content", "x"); code != 1 || !strings.Contains(out, "401") {
		t.Fatalf("exit %d: %s", code, out)
	}
}

func TestLocalAddress(t *testing.T) {
	for address, ok := range map[string]bool{
		"http://localhost:8080": true, "http://LOCALHOST": true, "http://127.0.0.1:18080": true, "https://localhost": true,
		"http://[::1]:8080": true, "http://localhost:8080/": true,

		"https://ezcv.example": false, "http://localhost.ezcv.example": false, "http://127.0.0.1.ezcv.example": false,
		"http://localhost@ezcv.example": false, "http://localhost:8080@ezcv.example": false, "http://ezcv.example#localhost": false,
		"http://ezcv.example/?localhost": false, "http://127.0.0.2:8080": false, "http://0.0.0.0:8080": false, "http://127.1:8080": false,
		"http://192.168.1.5:8080": false, "http://[::ffff:10.0.0.1]": false, "http://[::]:8080": false, "http://localhost.": false,
		"localhost:8080": false, "//localhost": false, "ftp://localhost": false, "": false, "http://": false,
	} {
		if err := localAddress(address); (err == nil) != ok {
			t.Errorf("%q: %v, want allowed %v", address, err, ok)
		}
	}
}

func TestNotify_RefusesOtherAddresses(t *testing.T) {
	if code, out := notify(t, settings, "--url", "http://ezcv.example", "--amount", "1", "--content", "x"); code != 2 || !strings.Contains(out, "only sends to this computer") {
		t.Fatalf("exit %d: %s", code, out)
	}
}

func TestNotify_DoesNotFollowARedirectAway(t *testing.T) {
	var reached atomic.Int32
	// Not one of the three allowed addresses, but one a test can listen on.
	listener, err := (&net.ListenConfig{}).Listen(t.Context(), "tcp", "127.0.0.2:0")
	if err != nil {
		t.Skipf("no second loopback address here: %v", err)
	}
	elsewhere := httptest.NewUnstartedServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { reached.Add(1) }))
	_ = elsewhere.Listener.Close()
	elsewhere.Listener = listener
	elsewhere.Start()
	defer elsewhere.Close()

	for _, status := range []int{http.StatusFound, http.StatusTemporaryRedirect, http.StatusPermanentRedirect} {
		srv := httptest.NewServer(http.RedirectHandler(elsewhere.URL, status))
		code, out := notify(t, settings, "--url", srv.URL, "--amount", "1", "--content", "x")
		srv.Close()
		if code != 1 || !strings.Contains(out, "only sends to this computer") {
			t.Errorf("%d: exit %d: %s", status, code, out)
		}
	}
	if n := reached.Load(); n != 0 {
		t.Errorf("%d requests left for the other address", n)
	}
}

// A name may be allowed and still lead elsewhere, by the hosts file or DNS.
func TestDialLocal_LooksAtTheRealAddress(t *testing.T) {
	for address, ok := range map[string]bool{
		"127.0.0.1:80": true, "[::1]:80": true, "10.0.0.1:80": false, "93.184.216.34:443": false, "[2001:db8::1]:80": false, "127.0.0.2:80": false,
	} {
		if err := dialLocal("tcp", address, nil); (err == nil) != ok {
			t.Errorf("%s: %v, want allowed %v", address, err, ok)
		}
	}
}

func TestNotify_NeedsItsInput(t *testing.T) {
	without := func(missing string) func(string) string {
		return func(name string) string {
			if name == missing {
				return ""
			}
			return settings(name)
		}
	}
	for name, tc := range map[string]struct {
		env  func(string) string
		args []string
		says string
	}{
		"secret":  {without("SEPAY_WEBHOOK_SECRET"), []string{"--amount", "1", "--content", "x"}, "SEPAY_WEBHOOK_SECRET"},
		"account": {without("PAYMENT_ACCOUNT"), []string{"--amount", "1", "--content", "x"}, "PAYMENT_ACCOUNT"},
		"amount":  {settings, []string{"--content", "x"}, "--amount"},
		"content": {settings, []string{"--amount", "1"}, "--content"},
		"time":    {settings, []string{"--amount", "1", "--content", "x", "--at", "today"}, "--at"},
		"extra":   {settings, []string{"--amount", "1", "--content", "x", "y"}, "y"},
	} {
		if code, out := notify(t, tc.env, tc.args...); code != 2 || !strings.Contains(out, tc.says) {
			t.Errorf("%s: exit %d: %s", name, code, out)
		}
	}
}
