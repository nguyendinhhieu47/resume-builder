package mail

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

var testMessage = Message{
	From:    "EzCV <no-reply@ezcv.test>",
	To:      "an.nguyen@example.com",
	Subject: "Mã xác nhận",
	Text:    "Mã của bạn: 483920",
	HTML:    "<p>483920</p>",
}

func selectWith(appEnv, key, from string) (Transport, *bytes.Buffer) {
	logs := &bytes.Buffer{}
	return Select(Options{AppEnv: appEnv, APIKey: key, From: from}, slog.New(slog.NewTextHandler(logs, nil))), logs
}

func TestSelect_ResendWhenKeyAndSenderAreSet(t *testing.T) {
	for _, env := range []string{"development", "staging", "production"} {
		got, logs := selectWith(env, "re_key", "no-reply@ezcv.test")
		if _, ok := got.(*Resend); !ok || !got.Enabled() {
			t.Errorf("%s: got %T", env, got)
		}
		if logs.Len() != 0 {
			t.Errorf("%s: unexpected log %s", env, logs)
		}
	}
}

func TestSelect_DevelopmentWithoutKeyLogsTheMessage(t *testing.T) {
	got, logs := selectWith("development", "", "")
	if !got.Enabled() {
		t.Fatal("the development log transport must be enabled")
	}
	if err := got.Send(context.Background(), testMessage); err != nil {
		t.Fatalf("send: %v", err)
	}
	for _, want := range []string{testMessage.To, "483920"} {
		if !strings.Contains(logs.String(), want) {
			t.Errorf("log must show %q: %s", want, logs)
		}
	}
}

// Nothing but the exact development environment may ever put a code or an address in a log.
func TestSelect_OutsideDevelopmentNeverLogsAMessage(t *testing.T) {
	for _, env := range []string{"staging", "production", "", "Development", "dev", "test"} {
		for _, half := range [][2]string{{"", ""}, {"re_key", ""}, {"", "no-reply@ezcv.test"}} {
			got, logs := selectWith(env, half[0], half[1])
			if got.Enabled() {
				t.Errorf("env %q %v: must be disabled, got %T", env, half, got)
			}
			if strings.Count(logs.String(), "level=WARN") != 1 {
				t.Errorf("env %q: want one startup warning, got %s", env, logs)
			}
			if err := got.Send(context.Background(), testMessage); err == nil {
				t.Errorf("env %q: a disabled transport must refuse to send", env)
			}
			for _, secret := range []string{testMessage.To, "483920", "re_key"} {
				if strings.Contains(logs.String(), secret) {
					t.Errorf("env %q: log leaks %q: %s", env, secret, logs)
				}
			}
		}
	}
}

func resendAt(t *testing.T, h http.HandlerFunc) *Resend {
	t.Helper()
	server := httptest.NewServer(h)
	t.Cleanup(server.Close)
	r := NewResend("re_secret_key")
	r.url = server.URL + "/emails"
	return r
}

func TestResend_Request(t *testing.T) {
	var called bool
	r := resendAt(t, func(w http.ResponseWriter, req *http.Request) {
		called = true
		if req.Method != http.MethodPost || req.URL.Path != "/emails" {
			t.Errorf("%s %s", req.Method, req.URL.Path)
		}
		if got := req.Header.Get("Authorization"); got != "Bearer re_secret_key" {
			t.Errorf("authorization = %q", got)
		}
		if got := req.Header.Get("Content-Type"); got != "application/json" {
			t.Errorf("content type = %q", got)
		}
		var body map[string]any
		raw, _ := io.ReadAll(req.Body)
		if err := json.Unmarshal(raw, &body); err != nil {
			t.Errorf("body: %v", err)
		}
		to, _ := body["to"].([]any)
		if len(body) != 5 || body["from"] != testMessage.From || len(to) != 1 || to[0] != testMessage.To ||
			body["subject"] != testMessage.Subject || body["text"] != testMessage.Text || body["html"] != testMessage.HTML {
			t.Errorf("body = %s", raw)
		}
		w.WriteHeader(http.StatusOK)
	})
	if err := r.Send(context.Background(), testMessage); err != nil || !called {
		t.Fatalf("send = %v, called %v", err, called)
	}
}

func TestResend_Endpoint(t *testing.T) {
	r := NewResend("k")
	if r.url != "https://api.resend.com/emails" || r.client.Timeout != 8*time.Second {
		t.Fatalf("url %q, timeout %v", r.url, r.client.Timeout)
	}
}

func TestResend_NonSuccessStatusIsAnErrorWithoutAddressOrBody(t *testing.T) {
	for _, status := range []int{http.StatusFound, http.StatusBadRequest, http.StatusTooManyRequests, http.StatusInternalServerError} {
		r := resendAt(t, func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Location", "/elsewhere")
			w.WriteHeader(status)
			_, _ = w.Write([]byte(`{"message":"bad recipient an.nguyen@example.com"}`))
		})
		err := r.Send(context.Background(), testMessage)
		if err == nil || !strings.Contains(err.Error(), http.StatusText(status)) {
			t.Fatalf("status %d: err = %v", status, err)
		}
		for _, secret := range []string{"an.nguyen", "bad recipient", "483920", "re_secret_key"} {
			if strings.Contains(err.Error(), secret) {
				t.Errorf("status %d: error leaks %q: %v", status, secret, err)
			}
		}
	}
}

func TestResend_SlowServerTimesOut(t *testing.T) {
	release := make(chan struct{})
	r := resendAt(t, func(http.ResponseWriter, *http.Request) { <-release })
	t.Cleanup(func() { close(release) }) // runs before the server's Close
	r.client.Timeout = 50 * time.Millisecond
	if err := r.Send(context.Background(), testMessage); err == nil {
		t.Fatal("want a timeout error")
	}
}
