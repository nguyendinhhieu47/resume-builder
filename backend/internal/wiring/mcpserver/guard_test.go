package mcpserver

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	agentapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/app"
	agentdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/domain"
	aiapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	docapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	docdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	trackerapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/app"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/ratelimit"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/auth"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

// faultyDocRepo fails its reads the way a broken database or a bug would.
type faultyDocRepo struct {
	*stubDocRepo
	fail func() error
}

func (r *faultyDocRepo) GetByID(ctx context.Context, uid, id uuid.UUID) (docdomain.Document, error) {
	if r.fail != nil {
		return docdomain.Document{}, r.fail()
	}
	return r.stubDocRepo.GetByID(ctx, uid, id)
}

func TestTools_SurvivePanicsAndKeepCausesPrivate(t *testing.T) {
	repo := &faultyDocRepo{stubDocRepo: &stubDocRepo{docs: map[uuid.UUID]docdomain.Document{}}}
	agents := agentapp.NewService(uow.Noop{}, &stubAgentTokenRepo{tokens: map[uuid.UUID]agentdomain.AgentToken{}}, &stubAuditRepo{}, allowAll{})
	srv := httptest.NewServer(middleware.RequireAgentAuth("test-secret-32-bytes-long-12345678", agents, nil)(NewHandler(Dependencies{
		Docs:    docapp.NewService(uow.Noop{}, repo, &stubVerRepo{}, stubShareHasher{}, allowAll{}),
		Tracker: trackerapp.NewService(uow.Noop{}, stubAppRepo{}, allowAll{}),
		AI:      aiapp.NewService(stubAIGateway{}, aiapp.ProviderDefaults{}),
		Agents:  agents,
		AppEnv:  "test",
	})))
	defer srv.Close()

	user := uuid.New()
	issued, err := agents.CreatePairing(t.Context(), user, true, agentapp.CreatePairingCommand{Name: "Claude"})
	if err != nil {
		t.Fatal(err)
	}
	client := mcp.NewClient(&mcp.Implementation{Name: "test", Version: "1"}, nil)
	session, err := client.Connect(t.Context(), &mcp.StreamableClientTransport{
		Endpoint:   srv.URL,
		HTTPClient: &http.Client{Transport: bearerRoundTripper{token: issued.RawToken, base: http.DefaultTransport}},
	}, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = session.Close() }()

	call := func(args map[string]any) string {
		t.Helper()
		res, err := session.CallTool(t.Context(), &mcp.CallToolParams{Name: "get_document", Arguments: args})
		if err != nil {
			t.Fatalf("call: %v", err)
		}
		if !res.IsError {
			t.Fatal("want an error result")
		}
		text, _ := json.Marshal(res.Content)
		return string(text)
	}
	id := map[string]any{"id": uuid.NewString()}

	for name, tc := range map[string]struct {
		fail func() error
		want string
	}{
		"panic":        {func() error { panic("SECRET nil map") }, "INTERNAL_ERROR"},
		"internal":     {func() error { return errs.Internal("DB_READ", "Failed to read", errors.New("SECRET host=db")) }, "DB_READ: Failed to read"},
		"unclassified": {func() error { return errors.New("SECRET dial tcp") }, "INTERNAL_ERROR"},
		"expected":     {func() error { return errs.NotFound("NOT_FOUND", "Document not found") }, "NOT_FOUND: Document not found"},
	} {
		repo.fail = tc.fail
		if got := call(id); !strings.Contains(got, tc.want) || strings.Contains(got, "SECRET") {
			t.Errorf("%s: %s", name, got)
		}
	}
	// An agent has to learn which argument was wrong.
	repo.fail = nil
	if got := call(map[string]any{"id": 5}); !strings.Contains(got, "validating") {
		t.Errorf("bad argument: %s", got)
	}
}

// More tokens give one user no more calls.
func TestLimits_CountTheUserAcrossTokens(t *testing.T) {
	l := newLimits(ratelimit.NewMemoryStore())
	r := httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/mcp", nil)
	user, allowed := uuid.New(), 0
	for range 5 {
		token := uuid.New()
		for range l.pat.Limit {
			if l.allow(auth.Principal{UserID: user, TokenID: &token, AuthType: "pat"}, r) {
				allowed++
			}
		}
	}
	if allowed != l.user.Limit {
		t.Errorf("allowed %d calls, want %d", allowed, l.user.Limit)
	}
	other := uuid.New()
	if !l.allow(auth.Principal{UserID: uuid.New(), TokenID: &other, AuthType: "pat"}, r) {
		t.Error("another user is held up")
	}
}
