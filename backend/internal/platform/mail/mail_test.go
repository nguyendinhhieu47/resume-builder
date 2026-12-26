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

func newWith(o Options) (Transport, *bytes.Buffer, error) {
	logs := &bytes.Buffer{}
	got, err := New(o, slog.New(slog.NewTextHandler(logs, nil)))
	return got, logs, err
}

func TestNew_DriverDecidesTheTransport(t *testing.T) {
	settings := Options{ResendAPIKey: "re_key", SMTP: SMTPSettings{Host: "smtp.example.com", Port: 587, Username: "u", Password: "p"}}
	for _, env := range []string{"development", "staging", "production"} {
		settings.AppEnv = env

		settings.Driver = "resend"
		got, logs, err := newWith(settings)
		if _, ok := got.(*Resend); !ok || err != nil || !got.Enabled() || logs.Len() != 0 {
			t.Errorf("%s resend: got %T, %v, log %s", env, got, err, logs)
		}
		settings.Driver = "smtp"
		got, logs, err = newWith(settings)
		if _, ok := got.(*SMTP); !ok || err != nil || !got.Enabled() || logs.Len() != 0 {
			t.Errorf("%s smtp: got %T, %v, log %s", env, got, err, logs)
		}
	}
}

func TestNew_RefusesADriverItCannotRun(t *testing.T) {
	full := SMTPSettings{Host: "smtp.example.com", Port: 587, Username: "user", Password: "hidden"}
	without := func(change func(*SMTPSettings)) SMTPSettings { s := full; change(&s); return s }
	for want, o := range map[string]Options{
		"EMAIL_DRIVER":   {Driver: "pigeon"},
		"RESEND_API_KEY": {Driver: "resend", SMTP: full},
		"SMTP_HOST":      {Driver: "smtp", SMTP: without(func(s *SMTPSettings) { s.Host = "" })},
		"SMTP_PORT":      {Driver: "smtp", SMTP: without(func(s *SMTPSettings) { s.Port = 70000 })},
		"SMTP_USERNAME":  {Driver: "smtp", SMTP: without(func(s *SMTPSettings) { s.Username = "" })},
		"SMTP_PASSWORD":  {Driver: "smtp", SMTP: without(func(s *SMTPSettings) { s.Password = "" })},
	} {
		got, _, err := newWith(o)
		if got != nil || err == nil || !strings.Contains(err.Error(), want) || strings.Contains(err.Error(), "hidden") {
			t.Errorf("%s: got %T, err = %v", want, got, err)
		}
	}
}

func TestNew_DevelopmentWithoutDriverLogsTheMessage(t *testing.T) {
	got, logs, err := newWith(Options{AppEnv: "development"})
	if err != nil || !got.Enabled() {
		t.Fatalf("the development log transport must be enabled: %v", err)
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
func TestNew_OutsideDevelopmentNeverLogsAMessage(t *testing.T) {
	for _, env := range []string{"staging", "production", "", "Development", "dev", "test"} {
		got, logs, err := newWith(Options{AppEnv: env, ResendAPIKey: "re_key"})
		if err != nil || got.Enabled() {
			t.Fatalf("env %q: must be disabled, got %T, %v", env, got, err)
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

func resendAt(t *testing.T, h http.HandlerFunc) *Resend {
	t.Helper()
	server := httptest.NewServer(h)
	t.Cleanup(server.Close)
	r, err := NewResend("re_secret_key")
	if err != nil {
		t.Fatal(err)
	}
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
	r, err := NewResend("k")
	if err != nil || r.url != "https://api.resend.com/emails" || r.client.Timeout != 8*time.Second {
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
