package mail

import (
	"context"
	"log/slog"
)

// logTransport writes the whole message to the log, code and address included,
// so that development works without a provider. Only Select creates it.
type logTransport struct{ logger *slog.Logger }

func (t logTransport) Enabled() bool { return true }

func (t logTransport) Send(ctx context.Context, m Message) error {
	t.logger.InfoContext(ctx, "email not sent (development, no RESEND_API_KEY)", "to", m.To, "subject", m.Subject, "text", m.Text)
	return nil
}
