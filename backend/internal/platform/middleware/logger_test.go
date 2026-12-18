package middleware

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
)

func TestStructuredLogger_LogsFailuresOnly(t *testing.T) {
	var buf bytes.Buffer
	logger := slog.New(slog.NewJSONHandler(&buf, &slog.HandlerOptions{Level: slog.LevelInfo}))

	r := chi.NewRouter()
	r.Use(chimw.RequestID)
	r.Use(StructuredLogger(logger))
	r.Get("/items/{id}", func(w http.ResponseWriter, req *http.Request) {
		switch chi.URLParam(req, "id") {
		case "missing":
			w.WriteHeader(http.StatusNotFound)
		case "broken":
			w.WriteHeader(http.StatusInternalServerError)
		default:
			w.WriteHeader(http.StatusOK)
		}
	})

	do := func(path string) {
		req := httptest.NewRequestWithContext(t.Context(), http.MethodGet, path, nil)
		req.Header.Set("x-vercel-id", "fra1::trace-1")
		r.ServeHTTP(httptest.NewRecorder(), req)
	}

	do("/items/ok")
	if buf.Len() != 0 {
		t.Fatalf("successful request logged at info level: %s", buf.String())
	}

	do("/items/missing")
	do("/items/broken")

	lines := strings.Split(strings.TrimSpace(buf.String()), "\n")
	if len(lines) != 2 {
		t.Fatalf("got %d log lines, want 2:\n%s", len(lines), buf.String())
	}
	wantLevels := []string{"WARN", "ERROR"}
	wantStatus := []float64{404, 500}
	for i, line := range lines {
		var rec map[string]any
		if err := json.Unmarshal([]byte(line), &rec); err != nil {
			t.Fatalf("decode log line %q: %v", line, err)
		}
		if rec["msg"] != "request failed" {
			t.Errorf("line %d msg = %v, want request failed", i, rec["msg"])
		}
		if rec["level"] != wantLevels[i] {
			t.Errorf("line %d level = %v, want %s", i, rec["level"], wantLevels[i])
		}
		if rec["status"] != wantStatus[i] {
			t.Errorf("line %d status = %v, want %v", i, rec["status"], wantStatus[i])
		}
		if rec["traceId"] != "fra1::trace-1" {
			t.Errorf("line %d traceId = %v", i, rec["traceId"])
		}
		if rec["method"] != http.MethodGet {
			t.Errorf("line %d method = %v", i, rec["method"])
		}
		if rec["route"] != "/items/{id}" {
			t.Errorf("line %d route = %v, want chi pattern", i, rec["route"])
		}
		if _, ok := rec["durationMs"]; !ok {
			t.Errorf("line %d missing durationMs", i)
		}
	}
}

func TestStructuredLogger_LogsSuccessAtDebug(t *testing.T) {
	var buf bytes.Buffer
	logger := slog.New(slog.NewJSONHandler(&buf, &slog.HandlerOptions{Level: slog.LevelDebug}))
	h := StructuredLogger(logger)(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))
	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/ping", nil))
	if !strings.Contains(buf.String(), `"level":"DEBUG"`) {
		t.Fatalf("expected a debug line for a successful request, got %q", buf.String())
	}
}
