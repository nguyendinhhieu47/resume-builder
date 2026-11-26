package mcpserver

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	agentapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/app"
	agentdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/domain"
	aiapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/app"
	docapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	docdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	trackerapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/app"
	trackerdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/realtime"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

type stubDocRepo struct {
	docs map[uuid.UUID]docdomain.Document
}

func (r *stubDocRepo) ListByUser(_ context.Context, uid uuid.UUID, _ bool) ([]docdomain.Document, error) {
	var out []docdomain.Document
	for _, d := range r.docs {
		if d.UserID == uid && d.DeletedAt == nil {
			out = append(out, d)
		}
	}
	return out, nil
}
func (r *stubDocRepo) CountActiveByUser(_ context.Context, uid uuid.UUID) (int, error) {
	c := 0
	for _, d := range r.docs {
		if d.UserID == uid && d.DeletedAt == nil {
			c++
		}
	}
	return c, nil
}
func (r *stubDocRepo) GetLatestActiveResume(context.Context, uuid.UUID) (docdomain.Document, error) {
	return docdomain.Document{}, errs.NotFound("NOT_FOUND", "none")
}
func (r *stubDocRepo) GetByID(_ context.Context, uid, docID uuid.UUID) (docdomain.Document, error) {
	d, ok := r.docs[docID]
	if !ok || d.UserID != uid {
		return docdomain.Document{}, errs.NotFound("NOT_FOUND", "not found")
	}
	return d, nil
}
func (r *stubDocRepo) GetByIDForUpdate(ctx context.Context, uid, docID uuid.UUID) (docdomain.Document, error) {
	return r.GetByID(ctx, uid, docID)
}
func (r *stubDocRepo) Create(_ context.Context, d docdomain.Document) (docdomain.Document, error) {
	d.ID = uuid.New()
	now := time.Now().UTC()
	d.CreatedAt = now
	d.UpdatedAt = now
	r.docs[d.ID] = d
	return d, nil
}
func (r *stubDocRepo) Save(_ context.Context, d docdomain.Document) (docdomain.Document, error) {
	d.UpdatedAt = time.Now().UTC()
	r.docs[d.ID] = d
	return d, nil
}
func (r *stubDocRepo) SoftDelete(context.Context, uuid.UUID, uuid.UUID) error { return nil }
func (r *stubDocRepo) Restore(context.Context, uuid.UUID, uuid.UUID) (docdomain.Document, error) {
	return docdomain.Document{}, nil
}
func (r *stubDocRepo) TransferOwnership(context.Context, uuid.UUID, uuid.UUID) error { return nil }
func (r *stubDocRepo) GetPublicBySlug(context.Context, string, string) (docdomain.Document, error) {
	return docdomain.Document{}, errs.NotFound("NOT_FOUND", "not found")
}
func (r *stubDocRepo) IncrementViewCount(context.Context, uuid.UUID) error { return nil }

type stubVerRepo struct {
	versions []docdomain.DocumentVersion
}

func (r *stubVerRepo) Create(_ context.Context, v docdomain.DocumentVersion) (docdomain.DocumentVersion, error) {
	v.ID = uuid.New()
	v.CreatedAt = time.Now().UTC()
	r.versions = append(r.versions, v)
	return v, nil
}
func (r *stubVerRepo) ListByDocument(_ context.Context, docID uuid.UUID) ([]docdomain.DocumentVersion, error) {
	var out []docdomain.DocumentVersion
	for _, v := range r.versions {
		if v.DocumentID == docID {
			out = append(out, v)
		}
	}
	return out, nil
}
func (r *stubVerRepo) GetByID(_ context.Context, docID, verID uuid.UUID) (docdomain.DocumentVersion, error) {
	for _, v := range r.versions {
		if v.DocumentID == docID && v.ID == verID {
			return v, nil
		}
	}
	return docdomain.DocumentVersion{}, errs.NotFound("NOT_FOUND", "not found")
}

type stubShareHasher struct{}

func (stubShareHasher) Hash(s string) (string, error) { return s, nil }
func (stubShareHasher) Compare(a, b string) bool      { return a == b }

type stubAppRepo struct{}

func (stubAppRepo) ListByUser(context.Context, uuid.UUID) ([]trackerdomain.JobApplication, error) {
	return nil, nil
}
func (stubAppRepo) CountByUser(context.Context, uuid.UUID) (int, error) { return 0, nil }
func (stubAppRepo) GetByIDForUpdate(context.Context, uuid.UUID, uuid.UUID) (trackerdomain.JobApplication, error) {
	return trackerdomain.JobApplication{}, errs.NotFound("NOT_FOUND", "not found")
}
func (stubAppRepo) Create(_ context.Context, a trackerdomain.JobApplication) (trackerdomain.JobApplication, error) {
	a.ID = uuid.New()
	return a, nil
}
func (stubAppRepo) Save(_ context.Context, a trackerdomain.JobApplication) (trackerdomain.JobApplication, error) {
	return a, nil
}
func (stubAppRepo) Delete(context.Context, uuid.UUID, uuid.UUID) error              { return nil }
func (stubAppRepo) TransferOwnership(context.Context, uuid.UUID, uuid.UUID) error { return nil }

type stubAgentTokenRepo struct {
	tokens map[uuid.UUID]agentdomain.AgentToken
}

func (r *stubAgentTokenRepo) Create(_ context.Context, tok agentdomain.AgentToken) (agentdomain.AgentToken, error) {
	tok.ID = uuid.New()
	tok.CreatedAt = time.Now().UTC()
	r.tokens[tok.ID] = tok
	return tok, nil
}
func (r *stubAgentTokenRepo) CountActiveByKind(context.Context, uuid.UUID, agentdomain.TokenKind) (int, error) {
	return 0, nil
}
func (r *stubAgentTokenRepo) ListByUserAndKind(context.Context, uuid.UUID, agentdomain.TokenKind) ([]agentdomain.AgentToken, error) {
	return nil, nil
}
func (r *stubAgentTokenRepo) GetByHashWithOwner(_ context.Context, h string) (agentdomain.AgentToken, agentdomain.TokenOwnerInfo, error) {
	for _, t := range r.tokens {
		if t.TokenHash == h {
			return t, agentdomain.TokenOwnerInfo{Role: "guest", IsAnonymous: true}, nil
		}
	}
	return agentdomain.AgentToken{}, agentdomain.TokenOwnerInfo{}, errs.NotFound("NOT_FOUND", "not found")
}
func (r *stubAgentTokenRepo) TouchUsage(context.Context, uuid.UUID, time.Time, *time.Time) error {
	return nil
}
func (r *stubAgentTokenRepo) SetClientNameIfEmpty(_ context.Context, id uuid.UUID, client string) error {
	t := r.tokens[id]
	t.ClientName = &client
	r.tokens[id] = t
	return nil
}
func (r *stubAgentTokenRepo) Revoke(context.Context, uuid.UUID, uuid.UUID) error      { return nil }
func (r *stubAgentTokenRepo) RevokeAllByUser(context.Context, uuid.UUID) error        { return nil }

type stubAuditRepo struct {
	logs []agentdomain.AuditLog
}

func (r *stubAuditRepo) Create(_ context.Context, l agentdomain.AuditLog) (agentdomain.AuditLog, error) {
	l.ID = uuid.New()
	r.logs = append(r.logs, l)
	return l, nil
}
func (r *stubAuditRepo) ListByUser(context.Context, uuid.UUID, int) ([]agentdomain.AuditLog, error) {
	return r.logs, nil
}

type stubAIGateway struct{}

func (stubAIGateway) CompleteOpenAICompatible(context.Context, string, string, string, string) (string, error) {
	return "", nil
}
func (stubAIGateway) CompleteGemini(context.Context, string, string, string) (string, error) {
	return "", nil
}

type bearerRoundTripper struct {
	token string
	base  http.RoundTripper
}

func (b bearerRoundTripper) RoundTrip(req *http.Request) (*http.Response, error) {
	clone := req.Clone(req.Context())
	if b.token != "" {
		clone.Header.Set("Authorization", "Bearer "+b.token)
	}
	return b.base.RoundTrip(clone)
}

func TestMCPServerAuthScopingAndSafeWrite(t *testing.T) {
	docRepo := &stubDocRepo{docs: make(map[uuid.UUID]docdomain.Document)}
	verRepo := &stubVerRepo{}
	docSvc := docapp.NewService(uow.Noop{}, docRepo, verRepo, stubShareHasher{})
	trackerSvc := trackerapp.NewService(uow.Noop{}, stubAppRepo{})
	aiSvc := aiapp.NewService(stubAIGateway{}, aiapp.ProviderDefaults{})
	tokRepo := &stubAgentTokenRepo{tokens: make(map[uuid.UUID]agentdomain.AgentToken)}
	auditRepo := &stubAuditRepo{}
	agentSvc := agentapp.NewService(uow.Noop{}, tokRepo, auditRepo)
	broker := realtime.NewBroker()

	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	handler := middleware.RequireAgentAuth("test-secret-32-bytes-long-12345678", agentSvc)(NewHandler(Dependencies{
		Docs:           docSvc,
		Tracker:        trackerSvc,
		AI:             aiSvc,
		Agents:         agentSvc,
		Broker:         broker,
		FrontendOrigin: "http://localhost:3000",
		AppEnv:         "test",
		Logger:         logger,
	}))

	srv := httptest.NewServer(handler)
	defer srv.Close()

	// Seed 2 documents for guest user
	guestID := uuid.New()
	validContent := json.RawMessage(`{
		"personalInfo": {"fullName": "Alex Mercer", "title": "Engineer", "email": "alex@example.com"},
		"experience": [],
		"education": [],
		"skills": [],
		"projects": []
	}`)
	doc1, _ := docSvc.Create(context.Background(), docdomain.NewDocumentParams{
		UserID:  guestID,
		Title:   "Target Resume",
		Content: validContent,
	}, true)
	doc2, _ := docSvc.Create(context.Background(), docdomain.NewDocumentParams{
		UserID:  guestID,
		Title:   "Other Resume",
		Content: validContent,
	}, true)

	// 1. Unauthenticated client can call public tools but not private tools.
	anonClient := mcp.NewClient(&mcp.Implementation{Name: "anon-inspector", Version: "1.0"}, nil)
	anonSession, err := anonClient.Connect(context.Background(), &mcp.StreamableClientTransport{
		Endpoint: srv.URL,
	}, nil)
	if err != nil {
		t.Fatalf("anon connect failed: %v", err)
	}
	defer anonSession.Close()

	tplRes, err := anonSession.CallTool(context.Background(), &mcp.CallToolParams{Name: "list_templates"})
	if err != nil || tplRes.IsError {
		t.Fatalf("list_templates failed for anon: err=%v res=%+v", err, tplRes)
	}
	privateRes, err := anonSession.CallTool(context.Background(), &mcp.CallToolParams{Name: "list_documents"})
	if err == nil && !privateRes.IsError {
		t.Fatal("expected list_documents to fail for unauthenticated caller")
	}

	// 2. Invalid bearer token returns HTTP 401.
	badReq, _ := http.NewRequest(http.MethodPost, srv.URL, strings.NewReader(`{}`))
	badReq.Header.Set("Authorization", "Bearer ezcv_pair_invalid")
	badResp, err := http.DefaultClient.Do(badReq)
	if err != nil {
		t.Fatalf("bad token request failed: %v", err)
	}
	badResp.Body.Close()
	if badResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 for invalid agent token, got %d", badResp.StatusCode)
	}

	// 3. Scoped pair token for doc1.
	issued, err := agentSvc.CreatePairing(context.Background(), guestID, true, agentapp.CreatePairingCommand{
		Name:       "Claude Code",
		DocumentID: &doc1.ID,
	})
	if err != nil {
		t.Fatalf("create pairing failed: %v", err)
	}

	eventsCh, cancelEvents := broker.Subscribe(guestID)
	defer cancelEvents()

	authHTTP := &http.Client{Transport: bearerRoundTripper{token: issued.RawToken, base: http.DefaultTransport}}
	agentClient := mcp.NewClient(&mcp.Implementation{Name: "claude-code", Version: "1.0"}, nil)
	agentSession, err := agentClient.Connect(context.Background(), &mcp.StreamableClientTransport{
		Endpoint:   srv.URL,
		HTTPClient: authHTTP,
	}, nil)
	if err != nil {
		t.Fatalf("agent connect failed: %v", err)
	}
	defer agentSession.Close()

	// list_documents returns only doc1
	listRes, err := agentSession.CallTool(context.Background(), &mcp.CallToolParams{Name: "list_documents"})
	if err != nil || listRes.IsError {
		t.Fatalf("list_documents failed: err=%v res=%+v", err, listRes)
	}
	listText := listRes.Content[0].(*mcp.TextContent).Text
	if !strings.Contains(listText, doc1.ID.String()) || strings.Contains(listText, doc2.ID.String()) {
		t.Fatalf("expected scoped list_documents to contain only doc1, got %s", listText)
	}

	// get_document on doc2 is forbidden
	forbiddenRes, err := agentSession.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "get_document",
		Arguments: map[string]any{"id": doc2.ID.String()},
	})
	if err == nil && !forbiddenRes.IsError {
		t.Fatal("expected get_document on out-of-scope doc2 to fail")
	}

	// update_document_content rejects invalid schema
	invalidUpdate, err := agentSession.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "update_document_content",
		Arguments: map[string]any{
			"documentId": doc1.ID.String(),
			"content":    map[string]any{"personalInfo": map[string]any{"fullName": "Missing fields"}},
		},
	})
	if err == nil && !invalidUpdate.IsError {
		t.Fatal("expected schema validation error on invalid content")
	}

	// update_document_content rejects stale expectedUpdatedAt
	staleUpdate, err := agentSession.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "update_document_content",
		Arguments: map[string]any{
			"documentId":        doc1.ID.String(),
			"expectedUpdatedAt": doc1.UpdatedAt.Add(-time.Minute).UTC().Format(time.RFC3339Nano),
			"content": map[string]any{
				"personalInfo": map[string]any{"fullName": "Alex Mercer", "title": "Staff", "email": "alex@example.com"},
				"experience":   []any{},
				"education":    []any{},
				"skills":       []any{},
				"projects":     []any{},
			},
		},
	})
	if err == nil && !staleUpdate.IsError {
		t.Fatal("expected conflict error on stale expectedUpdatedAt")
	}

	// update_document_content succeeds, creates snapshot, logs audit, and publishes SSE event
	okUpdate, err := agentSession.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "update_document_content",
		Arguments: map[string]any{
			"documentId":        doc1.ID.String(),
			"expectedUpdatedAt": doc1.UpdatedAt.UTC().Format(time.RFC3339Nano),
			"content": map[string]any{
				"personalInfo": map[string]any{"fullName": "Alex Mercer", "title": "Principal Engineer", "email": "alex@example.com"},
				"experience":   []any{},
				"education":    []any{},
				"skills":       []any{},
				"projects":     []any{},
			},
		},
	})
	if err != nil || okUpdate.IsError {
		t.Fatalf("expected valid update_document_content to succeed, err=%v res=%+v", err, okUpdate)
	}
	if len(verRepo.versions) != 1 {
		t.Fatalf("expected 1 auto-snapshot created, got %d", len(verRepo.versions))
	}
	if !strings.Contains(*verRepo.versions[0].Label, "claude-code") {
		t.Fatalf("expected snapshot label to mention claude-code, got %v", verRepo.versions[0].Label)
	}

	// Verify realtime events received (agent.connected + document.updated)
	sawUpdated := false
	deadline := time.After(time.Second)
loop:
	for {
		select {
		case ev := <-eventsCh:
			if ev.Type == "document.updated" && ev.DocumentID == doc1.ID.String() {
				sawUpdated = true
				break loop
			}
		case <-deadline:
			break loop
		}
	}
	if !sawUpdated {
		t.Fatal("expected document.updated SSE event to be published")
	}
}
