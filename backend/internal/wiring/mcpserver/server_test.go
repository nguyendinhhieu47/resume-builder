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
	aidomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/ai/domain"
	docapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	docdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	trackerapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/app"
	trackerdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

type stubDocRepo struct {
	docs map[uuid.UUID]docdomain.Document
}

type stubPDFRenderer struct {
	pdfBytes []byte
}

func (s *stubPDFRenderer) RenderPDF(_ context.Context, _ docdomain.Document, _ string) ([]byte, error) {
	return s.pdfBytes, nil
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
func (r *stubDocRepo) ListSummariesByUser(ctx context.Context, uid uuid.UUID, includeTrashed bool) ([]docdomain.Document, error) {
	return r.ListByUser(ctx, uid, includeTrashed)
}
func (r *stubDocRepo) CountByUser(_ context.Context, userID uuid.UUID) (active, stored int, err error) {
	for _, d := range r.docs {
		if d.UserID != userID {
			continue
		}
		stored++
		if d.DeletedAt == nil {
			active++
		}
	}
	return active, stored, nil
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
	now := time.Now().UTC()
	if prev, ok := r.docs[d.ID]; ok && !now.Truncate(time.Millisecond).After(prev.UpdatedAt.Truncate(time.Millisecond)) {
		now = prev.UpdatedAt.Add(2 * time.Millisecond)
	}
	d.UpdatedAt = now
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
func (r *stubDocRepo) CurrentUsernameForPublicDocument(context.Context, string, string) (string, error) {
	return "", errs.NotFound("NOT_FOUND", "not found")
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
func (r *stubVerRepo) Prune(context.Context, uuid.UUID, int) (int64, error) { return 0, nil }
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
func (stubAppRepo) Delete(context.Context, uuid.UUID, uuid.UUID) error            { return nil }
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
func (r *stubAgentTokenRepo) Revoke(context.Context, uuid.UUID, uuid.UUID) error { return nil }
func (r *stubAgentTokenRepo) RevokeAllByUser(context.Context, uuid.UUID) error   { return nil }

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
func (r *stubAuditRepo) ListByUserSince(context.Context, uuid.UUID, time.Time, int) ([]agentdomain.AuditLog, error) {
	return r.logs, nil
}

type stubAIGateway struct{}

func (stubAIGateway) CompleteOpenAICompatible(context.Context, aidomain.PromptRequest) (string, aidomain.CallReport, error) {
	return "", aidomain.CallReport{}, nil
}
func (stubAIGateway) CompleteGemini(context.Context, aidomain.PromptRequest) (string, aidomain.CallReport, error) {
	return "", aidomain.CallReport{}, nil
}
func (stubAIGateway) CompleteWithTools(context.Context, aidomain.ToolCompletionRequest) (aidomain.ToolCompletionResponse, error) {
	return aidomain.ToolCompletionResponse{}, nil
}
func (stubAIGateway) CompleteStructuredJSON(context.Context, aidomain.StructuredJSONRequest) (json.RawMessage, aidomain.CallReport, error) {
	return json.RawMessage(`{}`), aidomain.CallReport{}, nil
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
	docSvc := docapp.NewService(uow.Noop{}, docRepo, verRepo, stubShareHasher{}, allowAll{})
	trackerSvc := trackerapp.NewService(uow.Noop{}, stubAppRepo{}, allowAll{})
	aiSvc := aiapp.NewService(stubAIGateway{}, aiapp.ProviderDefaults{})
	tokRepo := &stubAgentTokenRepo{tokens: make(map[uuid.UUID]agentdomain.AgentToken)}
	auditRepo := &stubAuditRepo{}
	agentSvc := agentapp.NewService(uow.Noop{}, tokRepo, auditRepo, allowAll{})

	pdfRenderer := &stubPDFRenderer{pdfBytes: []byte("%PDF-1.7\n%ezcv-test\n%%EOF")}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	handler := middleware.RequireAgentAuth("test-secret-32-bytes-long-12345678", agentSvc, nil)(NewHandler(Dependencies{
		Docs:           docSvc,
		Tracker:        trackerSvc,
		AI:             aiSvc,
		Agents:         agentSvc,
		PDFRenderer:    pdfRenderer,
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
	defer func() { _ = anonSession.Close() }()

	tplRes, err := anonSession.CallTool(context.Background(), &mcp.CallToolParams{Name: "list_templates"})
	if err != nil || tplRes.IsError {
		t.Fatalf("list_templates failed for anon: err=%v res=%+v", err, tplRes)
	}
	privateRes, err := anonSession.CallTool(context.Background(), &mcp.CallToolParams{Name: "list_documents"})
	if err == nil && !privateRes.IsError {
		t.Fatal("expected list_documents to fail for unauthenticated caller")
	}

	// 2. Invalid bearer token returns HTTP 401.
	badReq, _ := http.NewRequestWithContext(context.Background(), http.MethodPost, srv.URL, strings.NewReader(`{}`))
	badReq.Header.Set("Authorization", "Bearer ezcv_pair_invalid")
	badResp, err := http.DefaultClient.Do(badReq)
	if err != nil {
		t.Fatalf("bad token request failed: %v", err)
	}
	_ = badResp.Body.Close()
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

	authHTTP := &http.Client{Transport: bearerRoundTripper{token: issued.RawToken, base: http.DefaultTransport}}
	agentClient := mcp.NewClient(&mcp.Implementation{Name: "claude-code", Version: "1.0"}, nil)
	agentSession, err := agentClient.Connect(context.Background(), &mcp.StreamableClientTransport{
		Endpoint:   srv.URL,
		HTTPClient: authHTTP,
	}, nil)
	if err != nil {
		t.Fatalf("agent connect failed: %v", err)
	}
	defer func() { _ = agentSession.Close() }()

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

	// update_document_content rejects missing expectedUpdatedAt
	missingTsUpdate, err := agentSession.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "update_document_content",
		Arguments: map[string]any{
			"documentId": doc1.ID.String(),
			"content": map[string]any{
				"personalInfo": map[string]any{"fullName": "Alex Mercer", "title": "Staff", "email": "alex@example.com"},
				"experience":   []any{},
				"education":    []any{},
				"skills":       []any{},
				"projects":     []any{},
			},
		},
	})
	if err == nil && !missingTsUpdate.IsError {
		t.Fatal("expected error when expectedUpdatedAt is omitted")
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
	versionArgs := map[string]any{"documentId": doc1.ID.String(), "versionId": verRepo.versions[0].ID.String()}
	listed, listErr := agentSession.CallTool(t.Context(), &mcp.CallToolParams{Name: "list_versions", Arguments: map[string]any{"documentId": doc1.ID.String()}})
	one, oneErr := agentSession.CallTool(t.Context(), &mcp.CallToolParams{Name: "get_version", Arguments: versionArgs})
	if listErr != nil || oneErr != nil || listed.IsError || one.IsError {
		t.Fatalf("versions: %v %+v, %v %+v", listErr, listed, oneErr, one)
	}
	if text := listed.Content[0].(*mcp.TextContent).Text; strings.Contains(text, "personalInfo") || !strings.Contains(text, verRepo.versions[0].ID.String()) {
		t.Errorf("list_versions = %s, want the version without its content", text)
	}
	if text := one.Content[0].(*mcp.TextContent).Text; !strings.Contains(text, "personalInfo") || !strings.Contains(text, verRepo.versions[0].ID.String()) {
		t.Errorf("get_version = %s, want the version with its content", text)
	}
	if !strings.Contains(*verRepo.versions[0].Label, "claude-code") {
		t.Fatalf("expected snapshot label to mention claude-code, got %v", verRepo.versions[0].Label)
	}

	// Simulate manual user edit in the browser after MCP edit:
	// stale timestamp held by agent must be rejected, and fresh patch_document_content preserves manual edits.
	var mcpResult struct {
		Document struct {
			UpdatedAt string `json:"updatedAt"`
		} `json:"document"`
	}
	if unmErr := json.Unmarshal([]byte(okUpdate.Content[0].(*mcp.TextContent).Text), &mcpResult); unmErr != nil {
		t.Fatalf("unmarshal okUpdate response: %v", unmErr)
	}
	manualContent := json.RawMessage(`{
		"personalInfo": {"fullName": "Alex Mercer", "title": "Principal Engineer", "email": "alex@example.com", "phone": "+84 999 888 777"},
		"experience": [{"id": "00000000-0000-4000-8000-000000000099", "company": "Manual Edit Co", "position": "Architect", "startDate": "2025-01-01", "endDate": null, "highlights": ["Edited manually in UI"]}],
		"education": [],
		"skills": [],
		"projects": []
	}`)
	manualSaved, manualErr := docSvc.Update(context.Background(), guestID, doc1.ID, docapp.UpdateCommand{
		Content: manualContent,
	})
	if manualErr != nil {
		t.Fatalf("manual web update failed: %v", manualErr)
	}

	// Agent tries update_document_content with pre-manual-edit timestamp -> rejected!
	staleAfterManual, err := agentSession.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "update_document_content",
		Arguments: map[string]any{
			"documentId":        doc1.ID.String(),
			"expectedUpdatedAt": mcpResult.Document.UpdatedAt,
			"content": map[string]any{
				"personalInfo": map[string]any{"fullName": "Alex Mercer", "title": "Overwritten", "email": "alex@example.com"},
				"experience":   []any{},
				"education":    []any{},
				"skills":       []any{},
				"projects":     []any{},
			},
		},
	})
	if err == nil && !staleAfterManual.IsError {
		t.Fatal("expected stale MCP update after manual browser edit to fail with conflict")
	}

	// Agent calls get_document to observe manual edit and fresh updatedAt, then patches only skills.
	freshRes, err := agentSession.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "get_document",
		Arguments: map[string]any{"id": doc1.ID.String()},
	})
	if err != nil || freshRes.IsError {
		t.Fatalf("get_document failed: err=%v res=%+v", err, freshRes)
	}
	var freshDTO struct {
		UpdatedAt string `json:"updatedAt"`
	}
	_ = json.Unmarshal([]byte(freshRes.Content[0].(*mcp.TextContent).Text), &freshDTO)

	patchRes, err := agentSession.CallTool(context.Background(), &mcp.CallToolParams{
		Name: "patch_document_content",
		Arguments: map[string]any{
			"documentId":        doc1.ID.String(),
			"expectedUpdatedAt": freshDTO.UpdatedAt,
			"patch": map[string]any{
				"skills": []any{map[string]any{"name": "Backend", "keywords": []string{"Golang", "Kafka"}}},
			},
		},
	})
	if err != nil || patchRes.IsError {
		t.Fatalf("patch_document_content failed: err=%v res=%+v", err, patchRes)
	}

	latestDoc, _ := docSvc.Get(context.Background(), guestID, doc1.ID)
	var verified struct {
		PersonalInfo map[string]any   `json:"personalInfo"`
		Experience   []map[string]any `json:"experience"`
		Skills       []map[string]any `json:"skills"`
	}
	_ = json.Unmarshal(latestDoc.Content, &verified)
	if verified.PersonalInfo["phone"] != "+84 999 888 777" || len(verified.Experience) != 1 || verified.Experience[0]["company"] != "Manual Edit Co" {
		t.Fatalf("expected manual edits preserved after patch_document_content (manual ts=%v), got %+v", manualSaved.UpdatedAt, verified)
	}
	if len(verified.Skills) != 1 || verified.Skills[0]["name"] != "Backend" {
		t.Fatalf("expected patched skills applied, got %+v", verified.Skills)
	}

	// A change of the design leaves the other settings; a template that does not exist is refused.
	changeDesign := func(args map[string]any) *mcp.CallToolResult {
		t.Helper()
		args["documentId"] = doc1.ID.String()
		res, err := agentSession.CallTool(context.Background(), &mcp.CallToolParams{Name: "update_document_design", Arguments: args})
		if err != nil {
			t.Fatalf("update_document_design: %v", err)
		}
		return res
	}
	for _, design := range []map[string]any{{"primaryColor": "#111111"}, {"marginMm": 12}} {
		if res := changeDesign(map[string]any{"designConfig": design}); res.IsError {
			t.Fatalf("update_document_design(%v) = %+v", design, res.Content[0])
		}
	}
	if res := changeDesign(map[string]any{"templateId": "no-such-template"}); !res.IsError {
		t.Error("update_document_design took a template that does not exist")
	}
	designed, _ := docSvc.Get(context.Background(), guestID, doc1.ID)
	var design map[string]any
	_ = json.Unmarshal(designed.DesignConfig, &design)
	if design["primaryColor"] != "#111111" || design["marginMm"] != 12.0 || designed.TemplateID != latestDoc.TemplateID {
		t.Errorf("design = %s with template %s", designed.DesignConfig, designed.TemplateID)
	}

	// A template that is no longer offered: only the CV that has it may keep it.
	retired := map[string]any{"templateId": "swiss-grid", "designConfig": map[string]any{"marginMm": 14}}
	if res := changeDesign(retired); !res.IsError {
		t.Error("update_document_design moved a CV to a template that is no longer offered")
	}
	retiredID := "swiss-grid"
	if _, err := docSvc.Update(context.Background(), guestID, doc1.ID, docapp.UpdateCommand{TemplateID: &retiredID, IsGuest: true}); err != nil {
		t.Fatal(err)
	}
	if res := changeDesign(retired); res.IsError {
		t.Errorf("a CV lost the template it has: %+v", res.Content[0])
	}

	// Verify the write tools recorded audit entries that activity polling serves.
	sawUpdated := false
	for _, l := range auditRepo.logs {
		if l.ToolName == "patch_document_content" && l.Status == "ok" && l.TargetID != nil && *l.TargetID == doc1.ID && l.ClientName != nil {
			sawUpdated = true
		}
	}
	if !sawUpdated {
		t.Fatal("expected patch_document_content audit entry with documentId and clientName for activity polling")
	}

	// Verify export_document_pdf enforces document scoping and returns EmbeddedResource + audit log.
	deniedExport, err := agentSession.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "export_document_pdf",
		Arguments: map[string]any{"id": doc2.ID.String()},
	})
	if err == nil && !deniedExport.IsError {
		t.Fatal("expected export_document_pdf on out-of-scope document to fail")
	}

	exportRes, err := agentSession.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      "export_document_pdf",
		Arguments: map[string]any{"id": doc1.ID.String(), "language": "en", "includeBase64": true},
	})
	if err != nil || exportRes.IsError {
		t.Fatalf("export_document_pdf failed: err=%v res=%+v", err, exportRes)
	}
	if len(exportRes.Content) < 2 {
		t.Fatalf("expected text + EmbeddedResource contents, got %d items", len(exportRes.Content))
	}
	emb, ok := exportRes.Content[1].(*mcp.EmbeddedResource)
	if !ok || emb.Resource == nil || emb.Resource.MIMEType != "application/pdf" {
		t.Fatalf("expected application/pdf EmbeddedResource, got %#v", exportRes.Content[1])
	}
	if string(emb.Resource.Blob) != "%PDF-1.7\n%ezcv-test\n%%EOF" {
		t.Fatalf("unexpected exported PDF bytes: %q", string(emb.Resource.Blob))
	}
	var exportMeta struct {
		SizeBytes int    `json:"sizeBytes"`
		SHA256    string `json:"sha256"`
		Base64    string `json:"base64"`
	}
	_ = json.Unmarshal([]byte(exportRes.Content[0].(*mcp.TextContent).Text), &exportMeta)
	if exportMeta.SizeBytes != len(pdfRenderer.pdfBytes) || len(exportMeta.SHA256) != 64 || exportMeta.Base64 == "" {
		t.Fatalf("unexpected export metadata: %+v", exportMeta)
	}
}
