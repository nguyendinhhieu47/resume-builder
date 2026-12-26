package mail

import (
	"bufio"
	"context"
	"crypto/tls"
	"crypto/x509"
	"encoding/base64"
	"errors"
	"io"
	"mime"
	"mime/multipart"
	"mime/quotedprintable"
	"net"
	"net/http"
	"net/http/httptest"
	netmail "net/mail"
	"strings"
	"testing"
	"time"
)

// smtpServer is a mail server with one client. It answers "250 ok" unless
// replies names something else for a command; "" there means no answer at all.
type smtpServer struct {
	noStartTLS  bool
	implicitTLS bool
	replies     map[string]string

	commands []string // without STARTTLS's plain part: everything seen, in order
	plain    []string // commands that came before encryption
	data     string
	done     chan struct{}
}

// start runs the server and returns a transport that trusts and reaches it.
func (s *smtpServer) start(t *testing.T) *SMTP {
	t.Helper()
	// Only its certificate for 127.0.0.1 is used.
	certs := httptest.NewUnstartedServer(http.NotFoundHandler())
	certs.StartTLS()
	t.Cleanup(certs.Close)
	serverTLS := &tls.Config{Certificates: certs.TLS.Certificates, MinVersion: tls.VersionTLS12}
	roots := x509.NewCertPool()
	roots.AddCert(certs.Certificate())

	listener, err := (&net.ListenConfig{}).Listen(t.Context(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = listener.Close() })
	s.done = make(chan struct{})
	go func() {
		defer close(s.done)
		conn, err := listener.Accept()
		if err != nil {
			return
		}
		defer func() { _ = conn.Close() }()
		if s.implicitTLS {
			conn = tls.Server(conn, serverTLS)
		}
		s.serve(conn, serverTLS)
	}()

	client, err := NewSMTP(SMTPSettings{Host: "127.0.0.1", Port: listener.Addr().(*net.TCPAddr).Port, Username: "ezcv@example.com", Password: "app-password"})
	if err != nil {
		t.Fatal(err)
	}
	client.tls.RootCAs = roots
	client.implicitTLS = s.implicitTLS
	return client
}

func (s *smtpServer) serve(conn net.Conn, serverTLS *tls.Config) {
	encrypted := s.implicitTLS
	lines := bufio.NewReader(conn)
	say := func(text string) { _, _ = io.WriteString(conn, text+"\r\n") }
	say("220 ready")
	for {
		line, err := lines.ReadString('\n')
		if err != nil {
			return
		}
		line = strings.TrimRight(line, "\r\n")
		verb, _, _ := strings.Cut(line, " ")
		s.commands = append(s.commands, line)
		if !encrypted {
			s.plain = append(s.plain, verb)
		}
		if reply, ok := s.replies[verb]; ok {
			if reply != "" {
				say(reply)
			}
			continue
		}
		switch verb {
		case "EHLO":
			if encrypted || s.noStartTLS {
				say("250-hello\r\n250 AUTH PLAIN")
			} else {
				say("250-hello\r\n250 STARTTLS")
			}
		case "STARTTLS":
			say("220 go ahead")
			conn, encrypted = tls.Server(conn, serverTLS), true
			lines = bufio.NewReader(conn)
		case "AUTH":
			say("235 welcome")
		case "DATA":
			say("354 go ahead")
			var text strings.Builder
			for {
				part, err := lines.ReadString('\n')
				if err != nil {
					return
				}
				if part == ".\r\n" {
					break
				}
				text.WriteString(part)
			}
			s.data = text.String()
			if reply, ok := s.replies["."]; ok {
				say(reply)
				continue
			}
			say("250 queued")
		case "QUIT":
			say("221 bye")
			return
		default:
			say("250 ok")
		}
	}
}

func TestSMTP_SendsOverEncryptionOnly(t *testing.T) {
	for name, server := range map[string]*smtpServer{"STARTTLS": {}, "implicit TLS": {implicitTLS: true}} {
		t.Run(name, func(t *testing.T) {
			client := server.start(t)
			if !client.Enabled() {
				t.Fatal("must be enabled")
			}
			if err := client.Send(t.Context(), testMessage); err != nil {
				t.Fatal(err)
			}
			<-server.done
			seen := strings.Join(server.commands, "\n")
			login := base64.StdEncoding.EncodeToString([]byte("\x00ezcv@example.com\x00app-password"))
			for _, want := range []string{"AUTH PLAIN " + login, "MAIL FROM:<no-reply@ezcv.test>", "RCPT TO:<an.nguyen@example.com>", "QUIT"} {
				if !strings.Contains(seen, want) {
					t.Errorf("missing %q in:\n%s", want, seen)
				}
			}
			if got := strings.Join(server.plain, " "); got != "" && got != "EHLO STARTTLS" {
				t.Errorf("sent before encryption: %s", got)
			}
		})
	}
}

func TestSMTP_MessageSurvivesTheTrip(t *testing.T) {
	server := &smtpServer{}
	m := testMessage
	m.From = `"EzCV, Hỗ trợ" <no-reply@ezcv.test>`
	m.Subject = "Mã xác nhận email của bạn: 確認コードをお送りします, và một dòng tiêu đề thật dài"
	m.Text = "Mã của bạn: 483920\n.\n" + strings.Repeat("dài ", 400) + "\ncuối"
	if err := server.start(t).Send(t.Context(), m); err != nil {
		t.Fatal(err)
	}
	<-server.done
	for _, line := range strings.Split(server.data, "\r\n") {
		if len(line) > 998 || strings.Contains(line, "\n") {
			t.Fatalf("bad line of %d bytes: %.80q", len(line), line)
		}
	}

	// Leading dots are doubled on the way, as the protocol wants.
	got, err := netmail.ReadMessage(strings.NewReader(strings.ReplaceAll(server.data, "\r\n..", "\r\n.")))
	if err != nil {
		t.Fatal(err)
	}
	from, err := got.Header.AddressList("From")
	if err != nil || len(from) != 1 || from[0].Name != "EzCV, Hỗ trợ" || from[0].Address != "no-reply@ezcv.test" {
		t.Errorf("from = %v, %v", from, err)
	}
	if subject, err := new(mime.WordDecoder).DecodeHeader(got.Header.Get("Subject")); err != nil || subject != m.Subject {
		t.Errorf("subject = %q, %v", subject, err)
	}
	if date, err := got.Header.Date(); err != nil || time.Since(date).Abs() > time.Minute {
		t.Errorf("date = %v, %v", date, err)
	}
	if id := got.Header.Get("Message-ID"); !strings.HasPrefix(id, "<") || !strings.HasSuffix(id, "@ezcv.test>") {
		t.Errorf("message id = %q", id)
	}

	kind, params, err := mime.ParseMediaType(got.Header.Get("Content-Type"))
	if err != nil || kind != "multipart/alternative" {
		t.Fatalf("content type %q, %v", kind, err)
	}
	parts := multipart.NewReader(got.Body, params["boundary"])
	// The last part is the one mail apps prefer.
	for _, want := range [][2]string{{"text/plain; charset=utf-8", m.Text}, {"text/html; charset=utf-8", m.HTML}} {
		part, err := parts.NextRawPart()
		if err != nil {
			t.Fatal(err)
		}
		body, err := io.ReadAll(quotedprintable.NewReader(part))
		if err != nil || part.Header.Get("Content-Type") != want[0] || strings.ReplaceAll(string(body), "\r\n", "\n") != want[1] {
			t.Errorf("part %q = %.60q, %v", part.Header.Get("Content-Type"), body, err)
		}
	}
	if _, err := parts.NextRawPart(); !errors.Is(err, io.EOF) {
		t.Errorf("more parts than expected: %v", err)
	}
}

func TestSMTP_NoEncryptionMeansNoLogin(t *testing.T) {
	server := &smtpServer{noStartTLS: true}
	if err := server.start(t).Send(t.Context(), testMessage); err == nil {
		t.Fatal("want an error")
	}
	<-server.done
	for _, line := range server.commands {
		if !strings.HasPrefix(line, "EHLO") && line != "QUIT" {
			t.Errorf("sent without encryption: %s", line)
		}
	}
}

func TestSMTP_UntrustedCertificateIsRefused(t *testing.T) {
	server := &smtpServer{}
	client := server.start(t)
	client.tls.RootCAs = x509.NewCertPool()
	if err := client.Send(t.Context(), testMessage); err == nil {
		t.Fatal("want an error")
	}
	<-server.done
	if strings.Contains(strings.Join(server.commands, "\n"), "AUTH") {
		t.Error("logged in to a server nobody vouches for")
	}
}

func TestSMTP_RefusalNamesTheStatusAndNothingPrivate(t *testing.T) {
	for verb, status := range map[string]string{"AUTH": "535", "MAIL": "553", "RCPT": "550", "DATA": "451", ".": "554"} {
		server := &smtpServer{replies: map[string]string{verb: status + " refused an.nguyen@example.com app-password"}}
		err := server.start(t).Send(t.Context(), testMessage)
		if err == nil || !strings.Contains(err.Error(), status) {
			t.Fatalf("%s: err = %v, want status %s", verb, err, status)
		}
		for _, secret := range []string{"an.nguyen", "ezcv@example.com", "app-password", "483920", "refused"} {
			if strings.Contains(err.Error(), secret) {
				t.Errorf("%s: error leaks %q: %v", verb, secret, err)
			}
		}
	}
}

// The server took the message: reporting a failure would make people ask for a second one.
func TestSMTP_ABadGoodbyeIsNoFailure(t *testing.T) {
	server := &smtpServer{replies: map[string]string{"QUIT": "421 going away"}}
	if err := server.start(t).Send(t.Context(), testMessage); err != nil {
		t.Fatal(err)
	}
}

func TestSMTP_CallerDeadlineIsRecognisable(t *testing.T) {
	client := (&smtpServer{replies: map[string]string{"RCPT": ""}}).start(t)
	ctx, cancel := context.WithTimeout(t.Context(), 300*time.Millisecond)
	defer cancel()
	if err := client.Send(ctx, testMessage); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("err = %v, want a deadline error", err)
	}
}

func TestSMTP_SilentServerTimesOut(t *testing.T) {
	client := (&smtpServer{replies: map[string]string{"EHLO": ""}}).start(t)
	if client.timeout != sendTimeout {
		t.Fatalf("timeout = %v", client.timeout)
	}
	client.timeout = 50 * time.Millisecond
	if err := client.Send(t.Context(), testMessage); err == nil {
		t.Fatal("want a timeout error")
	}
}

func TestSMTP_BadAddressIsNotRepeated(t *testing.T) {
	client := (&smtpServer{}).start(t)
	for _, to := range []string{"an.nguyen", "an.nguyen@example.com\r\nBcc: x@example.com"} {
		m := testMessage
		m.To = to
		if err := client.Send(t.Context(), m); err == nil || strings.Contains(err.Error(), "an.nguyen") {
			t.Errorf("%q: err = %v", to, err)
		}
	}
}

func TestNewSMTP_PortDecidesHowEncryptionStarts(t *testing.T) {
	for port, implicit := range map[int]bool{465: true, 587: false, 2525: false} {
		s, err := NewSMTP(SMTPSettings{Host: "smtp.gmail.com", Port: port, Username: "u", Password: "p"})
		if err != nil || s.implicitTLS != implicit || s.tls.ServerName != "smtp.gmail.com" || s.tls.InsecureSkipVerify {
			t.Errorf("port %d: %+v, %v", port, s, err)
		}
	}
}
