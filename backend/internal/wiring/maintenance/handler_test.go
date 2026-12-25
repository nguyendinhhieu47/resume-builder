package maintenance

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

const testSecret = "0123456789abcdef-cron"

func do(h http.Handler, auth string) *httptest.ResponseRecorder {
	req := httptest.NewRequestWithContext(context.Background(), http.MethodPost, "/api/v1/internal/jobs/maintenance", http.NoBody)
	if auth != "" {
		req.Header.Set("Authorization", auth)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestHandler_RejectsMissingOrWrongSecret(t *testing.T) {
	rl := &cutoffStep{fakeStep: fakeStep{n: 1}}
	h := Handler(testSecret, Deps{RateLimits: rl})

	for _, auth := range []string{"", "Bearer wrong-secret-value", "Basic " + testSecret, testSecret, "Bearer "} {
		if rec := do(h, auth); rec.Code != http.StatusUnauthorized {
			t.Errorf("auth %q: status = %d, want 401", auth, rec.Code)
		}
	}
	if rl.called {
		t.Fatal("maintenance must not run on rejected requests")
	}

	rec := do(Handler("", Deps{RateLimits: rl}), "Bearer ")
	if rec.Code != http.StatusServiceUnavailable {
		t.Errorf("unset secret: status = %d, want 503", rec.Code)
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body["code"] != "MAINTENANCE_DISABLED" {
		t.Errorf("unset secret: body = %v, want code MAINTENANCE_DISABLED", body)
	}
	if _, ok := body["traceId"]; !ok {
		t.Errorf("unset secret: body = %v, want a traceId", body)
	}
}

func TestHandler_ReturnsReport(t *testing.T) {
	rl := &cutoffStep{fakeStep: fakeStep{n: 7}}
	codes := &cutoffStep{fakeStep: fakeStep{n: 3}}
	rec := do(Handler(testSecret, Deps{RateLimits: rl, EmailChallenges: codes, Credits: &credits{}}), "Bearer "+testSecret)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body %s", rec.Code, rec.Body)
	}
	var got map[string]int64
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if got["rateLimitWindowsDeleted"] != 7 || got["emailChallengesDeleted"] != 3 ||
		got["staleHoldsReturned"] != 6 || got["transfersRecovered"] != 7 || got["attentionMailsSent"] != 8 {
		t.Fatalf("body = %v", got)
	}
}
