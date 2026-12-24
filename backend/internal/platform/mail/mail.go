// Package mail hands one finished message to an email provider. It knows nothing
// about what the message says: modules write their own texts.
package mail

import (
	"context"
	"log/slog"
)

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

// Options are the settings that decide the transport.
type Options struct {
	AppEnv string // the normalised APP_ENV
	APIKey string
	From   string
}

// Select returns Resend when both the key and the sender are set; otherwise the
// log transport in development, and elsewhere a disabled one after one warning.
// It is the only way to get the log transport, which prints codes and addresses.
func Select(o Options, logger *slog.Logger) Transport {
	switch {
	case o.APIKey != "" && o.From != "":
		return NewResend(o.APIKey)
	case o.AppEnv == "development":
		return logTransport{logger: logger}
	default:
		logger.Warn("email is not configured (RESEND_API_KEY, EMAIL_FROM): email features are off")
		return disabled{}
	}
}
