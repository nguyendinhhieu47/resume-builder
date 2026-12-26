// Package mail hands one finished message to an email provider. It knows nothing
// about what the message says: modules write their own texts.
//
// EMAIL_DRIVER picks the provider. To add one: implement Transport in a file of
// its own, add its settings to Options and config, and a case to New. A provider
// that offers SMTP needs none of that, only settings for the smtp driver.
package mail

import (
	"context"
	"fmt"
	"log/slog"
	"time"
)

// sendTimeout is how long one message may take, whatever the driver.
const sendTimeout = 8 * time.Second

// Message is one email, ready to send.
type Message struct {
	From, To, Subject, Text, HTML string
}

// Transport sends messages. Errors never carry an address or a message body.
type Transport interface {
	// Enabled is false when this server has no way to send email.
	Enabled() bool
	Send(ctx context.Context, m Message) error
}

// The values of EMAIL_DRIVER.
const (
	driverResend = "resend"
	driverSMTP   = "smtp"
)

// Options hold the settings of every driver; only those of Driver are looked at.
type Options struct {
	AppEnv       string // the normalised APP_ENV
	Driver       string // empty: no provider
	ResendAPIKey string
	SMTP         SMTPSettings
}

// New returns the transport of the chosen driver, or an error naming the setting
// it misses. Without a driver that is the log transport in development, and
// elsewhere a disabled one after one warning. New is the only way to get the log
// transport, which prints codes and addresses.
func New(o Options, logger *slog.Logger) (Transport, error) {
	switch o.Driver {
	case driverResend:
		return orError(NewResend(o.ResendAPIKey))
	case driverSMTP:
		return orError(NewSMTP(o.SMTP))
	case "":
		if o.AppEnv == "development" {
			return logTransport{logger: logger}, nil
		}
		logger.Warn("email is not configured (EMAIL_DRIVER, EMAIL_FROM): email features are off")
		return disabled{}, nil
	default:
		return nil, fmt.Errorf("EMAIL_DRIVER must be %s or %s", driverResend, driverSMTP)
	}
}

// orError keeps a nil pointer from becoming a Transport that is not nil.
func orError[T Transport](t T, err error) (Transport, error) {
	if err != nil {
		return nil, err
	}
	return t, nil
}
