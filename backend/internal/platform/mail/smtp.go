package mail

import (
	"context"
	"crypto/tls"
	"errors"
	"fmt"
	"net"
	netmail "net/mail"
	"net/smtp"
	"net/textproto"
	"strconv"
	"time"
)

// implicitTLSPort is where a mail server expects encryption from the first byte.
// On every other port the connection is upgraded with STARTTLS.
const implicitTLSPort = 465

// SMTPSettings are what a mail provider lists under "SMTP".
type SMTPSettings struct {
	Host               string
	Port               int
	Username, Password string
}

func (s SMTPSettings) validate() error {
	switch {
	case s.Host == "":
		return errors.New("SMTP_HOST must be set for EMAIL_DRIVER=smtp")
	case s.Port < 1 || s.Port > 65535:
		return errors.New("SMTP_PORT must be between 1 and 65535")
	case s.Username == "":
		return errors.New("SMTP_USERNAME must be set for EMAIL_DRIVER=smtp")
	case s.Password == "":
		return errors.New("SMTP_PASSWORD must be set for EMAIL_DRIVER=smtp")
	}
	return nil
}

// SMTP sends through any mail server that takes a login, Gmail's included. It
// never logs in or sends without encryption.
type SMTP struct {
	settings    SMTPSettings
	implicitTLS bool
	tls         *tls.Config
	timeout     time.Duration
}

var _ Transport = (*SMTP)(nil)

func NewSMTP(settings SMTPSettings) (*SMTP, error) {
	if err := settings.validate(); err != nil {
		return nil, err
	}
	return &SMTP{
		settings:    settings,
		implicitTLS: settings.Port == implicitTLSPort,
		tls:         &tls.Config{ServerName: settings.Host, MinVersion: tls.VersionTLS12},
		timeout:     sendTimeout,
	}, nil
}

func (s *SMTP) Enabled() bool { return true }

func (s *SMTP) Send(ctx context.Context, m Message) error {
	// The parser's errors quote the address, so they are left out.
	from, err := netmail.ParseAddress(m.From)
	if err != nil {
		return errors.New("smtp: the sender is not an address")
	}
	to, err := netmail.ParseAddress(m.To)
	if err != nil {
		return errors.New("smtp: the recipient is not an address")
	}
	body, err := encodeMIME(m, from, to, time.Now())
	if err != nil {
		return fmt.Errorf("smtp: encode: %w", err)
	}

	ctx, cancel := context.WithTimeout(ctx, s.timeout)
	defer cancel()
	if err := s.deliver(ctx, from.Address, to.Address, body); err != nil {
		if ctx.Err() != nil { // what failed is only a consequence
			return fmt.Errorf("smtp: %w", ctx.Err())
		}
		return err
	}
	return nil
}

func (s *SMTP) deliver(ctx context.Context, from, to string, body []byte) error {
	conn, err := (&net.Dialer{}).DialContext(ctx, "tcp", net.JoinHostPort(s.settings.Host, strconv.Itoa(s.settings.Port)))
	if err != nil {
		return stepError("connect", err)
	}
	defer func() { _ = conn.Close() }()
	// net/smtp knows no context: the end of ctx ends every read and write instead.
	defer context.AfterFunc(ctx, func() { _ = conn.Close() })()

	client, err := s.open(conn)
	if err != nil {
		return err
	}
	if err := client.Auth(smtp.PlainAuth("", s.settings.Username, s.settings.Password, s.settings.Host)); err != nil {
		return stepError("log in", err)
	}
	if err := client.Mail(from); err != nil {
		return stepError("sender", err)
	}
	if err := client.Rcpt(to); err != nil {
		return stepError("recipient", err)
	}
	w, err := client.Data()
	if err != nil {
		return stepError("message", err)
	}
	if _, err := w.Write(body); err != nil {
		return stepError("message", err)
	}
	if err := w.Close(); err != nil {
		return stepError("message", err)
	}
	// The server has the message now, however the goodbye goes.
	_ = client.Quit()
	return nil
}

// open greets the server and returns once the connection is encrypted.
func (s *SMTP) open(conn net.Conn) (*smtp.Client, error) {
	if s.implicitTLS {
		conn = tls.Client(conn, s.tls)
	}
	client, err := smtp.NewClient(conn, s.settings.Host)
	if err != nil {
		return nil, stepError("greeting", err)
	}
	if s.implicitTLS {
		return client, nil
	}
	if ok, _ := client.Extension("STARTTLS"); !ok {
		return nil, errors.New("smtp: the server offers no encryption")
	}
	if err := client.StartTLS(s.tls); err != nil {
		return nil, stepError("encryption", err)
	}
	return client, nil
}

// stepError says where sending stopped. Of what the server said it keeps only
// the status: the text may repeat an address.
func stepError(step string, err error) error {
	var reply *textproto.Error
	if errors.As(err, &reply) {
		return fmt.Errorf("smtp: %s: status %d", step, reply.Code)
	}
	var garbled textproto.ProtocolError
	if errors.As(err, &garbled) {
		return fmt.Errorf("smtp: %s: unreadable answer", step)
	}
	return fmt.Errorf("smtp: %s: %w", step, err)
}
