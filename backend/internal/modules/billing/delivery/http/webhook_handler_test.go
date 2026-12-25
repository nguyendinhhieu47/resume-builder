package httpdelivery

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/billing/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type fakeWebhook struct {
	readErr, handleErr error
	gotBody            string
	handled            []domain.Transfer
}

func (f *fakeWebhook) Read(_ http.Header, body []byte) (domain.Transfer, error) {
	f.gotBody = string(body)
	return domain.Transfer{ID: "1"}, f.readErr
}

func (f *fakeWebhook) HandleTransfer(_ context.Context, t domain.Transfer) error {
	f.handled = append(f.handled, t)
	return f.handleErr
}

func TestWebhook(t *testing.T) {
	post := func(f *fakeWebhook, body string, want int) map[string]any {
		t.Helper()
		return ask(t, NewWebhookHandler(f, f), http.MethodPost, "/", body, uuid.Nil, want)
	}

	f := &fakeWebhook{}
	if got := post(f, `{"id": 1}`, http.StatusOK); len(got) != 1 || got["success"] != true || f.gotBody != `{"id": 1}` || len(f.handled) != 1 {
		t.Fatalf("answer = %v, body %q", got, f.gotBody)
	}
	post(&fakeWebhook{}, strings.Repeat(" ", 64<<10), http.StatusOK)
	f = &fakeWebhook{}
	if got := post(f, strings.Repeat(" ", 64<<10+1), http.StatusBadRequest); got["code"] != "PAYLOAD_TOO_LARGE" || len(f.handled) != 0 {
		t.Errorf("too large = %v", got)
	}
	f = &fakeWebhook{readErr: errs.Unauthorized("INVALID_SIGNATURE", "no")}
	if got := post(f, `{}`, http.StatusUnauthorized); got["code"] != "INVALID_SIGNATURE" || len(f.handled) != 0 {
		t.Errorf("unsigned = %v", got)
	}
	// Whatever kind of error it is, SePay has to try again.
	for _, err := range []error{errors.New("commit"), errs.Internal("DB", "db", nil), errs.NotFound("GONE", "gone")} {
		if got := post(&fakeWebhook{handleErr: err}, `{}`, http.StatusInternalServerError); got["success"] != nil {
			t.Errorf("%v: %v", err, got)
		}
	}
}
