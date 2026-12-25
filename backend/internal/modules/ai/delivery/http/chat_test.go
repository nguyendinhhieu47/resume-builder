package httpdelivery

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type stubGuard struct {
	refusal   error
	settled   int
	delivered bool
}

func (g *stubGuard) Hold(context.Context, uuid.UUID, string) (uuid.UUID, error) {
	return uuid.New(), g.refusal
}

func (g *stubGuard) Settle(_ context.Context, _ uuid.UUID, delivered bool, _ domain.TokenUsage, _ int64) error {
	g.settled++
	g.delivered = delivered
	return nil
}

type stubGateway struct{ domain.CompletionGateway }

func (stubGateway) CompleteWithTools(context.Context, domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
	return domain.ToolCompletionResponse{Content: "Fine."}, nil
}

func ezcvHandler(t *testing.T, guard domain.CreditGuard) *Handler {
	t.Helper()
	ezcv, err := app.NewEzCVAI("owner-key", "", "gemini-3.5-flash-lite", domain.Price{Input: 300_000, Output: 2_500_000})
	if err != nil {
		t.Fatal(err)
	}
	return NewHandler(app.NewService(stubGateway{}, app.ProviderDefaults{EzCV: ezcv}).WithCredits(guard))
}

func chatRequest(t *testing.T, provider string) *http.Request {
	t.Helper()
	ctx := middleware.WithUserID(t.Context(), uuid.New())
	return httptest.NewRequestWithContext(ctx, http.MethodPost, "/ai/chat",
		strings.NewReader(`{"provider":"`+provider+`","messages":[{"role":"user","content":"hi"}]}`))
}

// What is refused before the answer starts is an ordinary error.
func TestChat_RefusalsAreNotStreams(t *testing.T) {
	refusal := errs.TooManyRequests("AI_PAUSED_TODAY", "paused")
	refusal.Meta = map[string]any{"resumesAt": "2026-12-25T17:00:00Z"}
	for provider, want := range map[string]struct {
		status int
		body   string
	}{
		"ezcv":   {http.StatusTooManyRequests, `"code":"AI_PAUSED_TODAY","message":"paused","resumesAt":"2026-12-25T17:00:00Z"`},
		"openai": {http.StatusUnprocessableEntity, `"code":"API_KEY_REQUIRED"`},
	} {
		rec := httptest.NewRecorder()
		ezcvHandler(t, &stubGuard{refusal: refusal}).Chat(rec, chatRequest(t, provider))
		if rec.Code != want.status || !strings.Contains(rec.Body.String(), want.body) || !strings.HasPrefix(rec.Header().Get("Content-Type"), "application/json") {
			t.Errorf("%s: %d %v %s", provider, rec.Code, rec.Header(), rec.Body)
		}
	}
}

func TestChat_Events(t *testing.T) {
	guard := &stubGuard{}
	rec := httptest.NewRecorder()
	ezcvHandler(t, guard).Chat(rec, chatRequest(t, "ezcv"))
	want := `data: {"type":"status","message":"Analyzing CV \u0026 context...","provider":"ezcv"}

data: {"type":"delta","delta":"Fine.","provider":"ezcv"}

data: {"type":"credit","outcome":"spent"}

data: {"type":"done","provider":"ezcv"}

`
	if rec.Body.String() != want || rec.Header().Get("Content-Type") != "text/event-stream; charset=utf-8" || !rec.Flushed {
		t.Errorf("%v\n%s", rec.Header(), rec.Body)
	}
	if guard.settled != 1 || !guard.delivered {
		t.Errorf("settled %d times, delivered %v", guard.settled, guard.delivered)
	}
}

// brokenWriter fails from the given event on, without the context noticing.
type brokenWriter struct {
	*httptest.ResponseRecorder
	event string
}

func (w brokenWriter) Write(b []byte) (int, error) {
	if strings.Contains(string(b), w.event) {
		return 0, errors.New("broken pipe")
	}
	return w.ResponseRecorder.Write(b)
}

func TestChat_CreditReturnsWhenWritingFails(t *testing.T) {
	for event, delivered := range map[string]bool{`"status"`: false, `"delta"`: false, `"credit"`: true} {
		guard := &stubGuard{}
		rec := httptest.NewRecorder()
		ezcvHandler(t, guard).Chat(brokenWriter{rec, event}, chatRequest(t, "ezcv"))
		if guard.settled != 1 || guard.delivered != delivered {
			t.Errorf("failing at %s: settled %d times, delivered %v", event, guard.settled, guard.delivered)
		}
	}
}
