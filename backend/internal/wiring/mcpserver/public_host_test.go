package mcpserver

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	aiapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	docapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	trackerapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

// On Vercel, and behind any proxy on the same machine, the server listens on a loopback address
// while the Host header carries the public name. httptest listens on loopback too, so this is the
// request a real agent makes in production.
func TestMCPAnswersOnItsPublicHostInProduction(t *testing.T) {
	const site = "https://ezcv.app"
	srv := httptest.NewServer(NewHandler(Dependencies{
		Docs:           docapp.NewService(uow.Noop{}, &stubDocRepo{}, &stubVerRepo{}, stubShareHasher{}, allowAll{}),
		Tracker:        trackerapp.NewService(uow.Noop{}, stubAppRepo{}, allowAll{}),
		AI:             aiapp.NewService(stubAIGateway{}, aiapp.ProviderDefaults{}),
		FrontendOrigin: site,
		AllowedOrigins: []string{"https://www.ezcv.app/"},
		AppEnv:         "production",
		Logger:         slog.New(slog.NewTextHandler(io.Discard, nil)),
	}))
	defer srv.Close()

	for _, tc := range []struct {
		name, host, origin string
		want               int
	}{
		{"agent without an Origin", "ezcv.app", "", http.StatusOK},
		{"browser on the site itself", "ezcv.app", site, http.StatusOK},
		{"browser on another host of the site", "www.ezcv.app", "https://www.ezcv.app", http.StatusOK},
		{"browser on another site", "ezcv.app", "https://evil.example", http.StatusForbidden},
		// DNS rebinding: the attacker's name resolves to this machine, so Host and Origin agree.
		{"rebound host name", "evil.example", "https://evil.example", http.StatusForbidden},
		{"local page in production", "ezcv.app", "http://localhost:3000", http.StatusForbidden},
	} {
		t.Run(tc.name, func(t *testing.T) {
			req, err := http.NewRequestWithContext(context.Background(), http.MethodPost, srv.URL,
				strings.NewReader(`{"jsonrpc":"2.0","id":1,"method":"ping"}`))
			if err != nil {
				t.Fatal(err)
			}
			req.Host = tc.host
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("Accept", "application/json, text/event-stream")
			if tc.origin != "" {
				req.Header.Set("Origin", tc.origin)
			}
			resp, err := http.DefaultClient.Do(req)
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = resp.Body.Close() }()
			if resp.StatusCode != tc.want {
				body, _ := io.ReadAll(resp.Body)
				t.Fatalf("got %d, want %d: %s", resp.StatusCode, tc.want, body)
			}
		})
	}
}
