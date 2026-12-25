package httpdelivery

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"

	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/httpx"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const maxWebhookBytes = 64 << 10

// transferReader checks that the payment service sent the body, and reads it.
// Unauthorized means that it did not.
type transferReader interface {
	Read(header http.Header, body []byte) (domain.Transfer, error)
}

type transferService interface {
	HandleTransfer(ctx context.Context, t domain.Transfer) error
}

// NewWebhookHandler takes in the reports of the payment service, which repeats
// one until it gets 200 with {"success": true}. The signature is the only
// protection, so it needs no session and no origin check, and a limit per IP
// address would only lose payments.
func NewWebhookHandler(reader transferReader, service transferService) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// The signature covers the bytes as they were sent.
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxWebhookBytes))
		if err != nil {
			if tooLarge := (*http.MaxBytesError)(nil); errors.As(err, &tooLarge) {
				err = errs.Validation("PAYLOAD_TOO_LARGE", "The body is too large")
			} else {
				err = errs.Validation("INVALID_BODY", "The body could not be read")
			}
			httpx.WriteError(w, r, err)
			return
		}
		transfer, err := reader.Read(r.Header, body)
		if err != nil {
			if !errs.IsKind(err, errs.KindUnauthorized) {
				// It is genuine, so it may be money that nobody will count.
				slog.ErrorContext(r.Context(), "a signed bank transfer could not be read", "traceId", httpx.TraceID(r), "err", err)
			}
			httpx.WriteError(w, r, err)
			return
		}
		if err := service.HandleTransfer(r.Context(), transfer); err != nil {
			httpx.WriteError(w, r, errs.Internal("TRANSFER_NOT_STORED", "The transfer could not be stored; please send it again", err))
			return
		}
		httpx.WriteJSON(w, http.StatusOK, map[string]bool{"success": true})
	})
}
