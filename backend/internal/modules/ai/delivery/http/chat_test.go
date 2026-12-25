package httpdelivery

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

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

type stubGateway struct {
	domain.CompletionGateway
	answer domain.ToolCompletionResponse
}

func (g stubGateway) CompleteWithTools(context.Context, domain.ToolCompletionRequest) (domain.ToolCompletionResponse, error) {
	return g.answer, nil
}

func ezcvHandler(t *testing.T, guard domain.CreditGuard) *Handler {
	t.Helper()
	return answeringHandler(t, guard, domain.ToolCompletionResponse{Content: "Fine."})
}

func answeringHandler(t *testing.T, guard domain.CreditGuard, answer domain.ToolCompletionResponse) *Handler {
	t.Helper()
	ezcv, err := app.NewEzCVAI("owner-key", "", "gemini-3.5-flash-lite", domain.Price{Input: 300_000, Output: 2_500_000})
	if err != nil {
		t.Fatal(err)
	}
	return NewHandler(app.NewService(stubGateway{answer: answer}, app.ProviderDefaults{EzCV: ezcv}).WithCredits(guard))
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

func TestChat_NoticeComesBeforeTheCredit(t *testing.T) {
	rec := httptest.NewRecorder()
	answeringHandler(t, &stubGuard{}, domain.ToolCompletionResponse{Content: "Fi", FinishReason: "length"}).Chat(rec, chatRequest(t, "ezcv"))
	want := `data: {"type":"notice","code":"ANSWER_CUT"}

data: {"type":"credit","outcome":"spent"}

data: {"type":"done","provider":"ezcv"}

`
	if !strings.HasSuffix(rec.Body.String(), want) {
		t.Errorf("%s", rec.Body)
	}
}

// Somebody who keeps the connection open and reads nothing must not keep the
// credit from being settled.
func TestChat_SettlesForAStalledReader(t *testing.T) {
	guard := &stubGuard{}
	// More than the buffers of a connection hold.
	h := answeringHandler(t, guard, domain.ToolCompletionResponse{Content: strings.Repeat("a", 4<<20)})
	h.eventTimeout = 300 * time.Millisecond
	done := make(chan struct{})
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer close(done)
		h.Chat(w, r.WithContext(middleware.WithUserID(r.Context(), uuid.New())))
	}))
	defer srv.Close()

	conn, err := (&net.Dialer{}).DialContext(t.Context(), "tcp", srv.Listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = conn.Close() }()
	body := `{"provider":"ezcv","messages":[{"role":"user","content":"hi"}]}`
	if _, err := fmt.Fprintf(conn, "POST / HTTP/1.1\r\nHost: ezcv\r\nContent-Type: application/json\r\nContent-Length: %d\r\n\r\n%s", len(body), body); err != nil {
		t.Fatal(err)
	}
	select {
	case <-done:
	case <-time.After(20 * time.Second):
		_ = conn.Close()
		<-done
		t.Fatal("the answer was still waiting for its reader")
	}
	if guard.settled != 1 {
		t.Errorf("settled %d times", guard.settled)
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
