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
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/middleware"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/writingrules"
)

const writingExpID = "22222222-2222-4222-8222-222222222222"

// flakyDocRepo can fail plain reads (GetByID) while locked reads for the write still work.
type flakyDocRepo struct {
	*stubDocRepo
	failGet bool
}

func (r *flakyDocRepo) GetByID(ctx context.Context, uid, docID uuid.UUID) (docdomain.Document, error) {
	if r.failGet {
		return docdomain.Document{}, errs.Internal("READ_FAILED", "simulated read failure", nil)
	}
	return r.stubDocRepo.GetByID(ctx, uid, docID)
}

type writingHarness struct {
	repo     *flakyDocRepo
	docSvc   *docapp.Service
	agentSvc *agentapp.Service
	url      string
	userID   uuid.UUID
}

func newWritingHarness(t *testing.T) *writingHarness {
	t.Helper()
	repo := &flakyDocRepo{stubDocRepo: &stubDocRepo{docs: make(map[uuid.UUID]docdomain.Document)}}
	docSvc := docapp.NewService(uow.Noop{}, repo, &stubVerRepo{}, stubShareHasher{}, allowAll{})
	agentSvc := agentapp.NewService(uow.Noop{}, &stubAgentTokenRepo{tokens: make(map[uuid.UUID]agentdomain.AgentToken)}, &stubAuditRepo{}, allowAll{})
	handler := middleware.RequireAgentAuth("test-secret-32-bytes-long-12345678", agentSvc, nil)(NewHandler(Dependencies{
		Docs:           docSvc,
		Tracker:        trackerapp.NewService(uow.Noop{}, stubAppRepo{}, allowAll{}),
		AI:             aiapp.NewService(stubAIGateway{}, aiapp.ProviderDefaults{}),
		Agents:         agentSvc,
		PDFRenderer:    &stubPDFRenderer{pdfBytes: []byte("%PDF-1.7\n%%EOF")},
		FrontendOrigin: "http://localhost:3000",
		AppEnv:         "test",
		Logger:         slog.New(slog.NewTextHandler(io.Discard, nil)),
	}))
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)
	return &writingHarness{repo: repo, docSvc: docSvc, agentSvc: agentSvc, url: srv.URL, userID: uuid.New()}
}

// connect opens a session; an empty token gives an anonymous session.
func (h *writingHarness) connect(t *testing.T, token string) *mcp.ClientSession {
	t.Helper()
	transport := &mcp.StreamableClientTransport{Endpoint: h.url}
	if token != "" {
		transport.HTTPClient = &http.Client{Transport: bearerRoundTripper{token: token, base: http.DefaultTransport}}
	}
	session, err := mcp.NewClient(&mcp.Implementation{Name: "writing-test", Version: "1.0"}, nil).Connect(context.Background(), transport, nil)
	if err != nil {
		t.Fatalf("connect: %v", err)
	}
	t.Cleanup(func() { _ = session.Close() })
	return session
}

func (h *writingHarness) authed(t *testing.T) *mcp.ClientSession {
	t.Helper()
	issued, err := h.agentSvc.CreatePairing(context.Background(), h.userID, false, agentapp.CreatePairingCommand{Name: "Claude Code"})
	if err != nil {
		t.Fatalf("pairing: %v", err)
	}
	return h.connect(t, issued.RawToken)
}

func resumeWith(highlights ...string) map[string]any {
	return map[string]any{
		"personalInfo": map[string]any{"fullName": "Alex Mercer", "title": "Engineer", "email": "alex@example.com"},
		"experience":   []any{experienceEntry(highlights...)},
		"education":    []any{},
		"skills":       []any{},
		"projects":     []any{},
	}
}

func experienceEntry(highlights ...string) map[string]any {
	return map[string]any{
		"id": writingExpID, "company": "Acme", "position": "Engineer",
		"startDate": "2022-01", "endDate": "Present", "highlights": highlights,
	}
}

func (h *writingHarness) seedResume(t *testing.T, highlights ...string) docdomain.Document {
	t.Helper()
	raw, _ := json.Marshal(resumeWith(highlights...))
	doc, err := h.docSvc.Create(context.Background(), docdomain.NewDocumentParams{UserID: h.userID, Title: "CV", Content: raw}, false)
	if err != nil {
		t.Fatalf("seed: %v", err)
	}
	return doc
}

func callJSON(t *testing.T, s *mcp.ClientSession, name string, args map[string]any) map[string]any {
	t.Helper()
	res, err := s.CallTool(context.Background(), &mcp.CallToolParams{Name: name, Arguments: args})
	if err != nil || res.IsError {
		t.Fatalf("%s failed: err=%v res=%+v", name, err, res)
	}
	var out map[string]any
	if err := json.Unmarshal([]byte(res.Content[0].(*mcp.TextContent).Text), &out); err != nil {
		t.Fatalf("%s: result is not JSON: %v", name, err)
	}
	return out
}

func warningsOf(t *testing.T, out map[string]any) []any {
	t.Helper()
	w, ok := out["writingWarnings"]
	if !ok {
		return nil
	}
	list, ok := w.([]any)
	if !ok {
		t.Fatalf("writingWarnings is not a list: %T", w)
	}
	return list
}

func TestMCPInstructionsIncludeWritingRules(t *testing.T) {
	h := newWritingHarness(t)
	instr := h.connect(t, "").InitializeResult().Instructions
	for _, want := range []string{"R1", "get_writing_guidelines", "expectedUpdatedAt", "writingWarnings"} {
		if !strings.Contains(instr, want) {
			t.Errorf("instructions lack %q", want)
		}
	}
}

func TestMCPGetWritingGuidelines(t *testing.T) {
	h := newWritingHarness(t)
	anon := h.connect(t, "")
	vi := callJSON(t, anon, "get_writing_guidelines", map[string]any{"language": "vi"})
	if vi["language"] != "vi" || !strings.Contains(vi["guidelines"].(string), "năng động") {
		t.Fatalf("vi guidelines = %v", vi["language"])
	}
	if vi["guidelines"] != writingrules.PromptFull("vi") {
		t.Error("vi guidelines differ from PromptFull(vi)")
	}
	if _, ok := vi["lexicon"].(map[string]any); !ok {
		t.Errorf("lexicon missing: %T", vi["lexicon"])
	}
	en := callJSON(t, anon, "get_writing_guidelines", map[string]any{})
	if en["language"] != "en" {
		t.Fatalf("default language = %v", en["language"])
	}
}

func TestMCPPatchReturnsWritingWarningsForChangedText(t *testing.T) {
	h := newWritingHarness(t)
	doc := h.seedResume(t, "Năng động")
	s := h.authed(t)

	out := callJSON(t, s, "patch_document_content", map[string]any{
		"documentId":        doc.ID.String(),
		"expectedUpdatedAt": doc.UpdatedAt.UTC().Format(time.RFC3339Nano),
		"patch":             map[string]any{"experience": []any{experienceEntry("Năng động", "Passionate builder")}},
	})
	warnings := warningsOf(t, out)
	if len(warnings) != 1 || !strings.EqualFold(warnings[0].(map[string]any)["phrase"].(string), "passionate") {
		t.Fatalf("warnings = %v", warnings)
	}

	updatedAt := out["document"].(map[string]any)["updatedAt"].(string)
	clean := callJSON(t, s, "patch_document_content", map[string]any{
		"documentId":        doc.ID.String(),
		"expectedUpdatedAt": updatedAt,
		"patch":             map[string]any{"skills": []any{map[string]any{"name": "Backend", "keywords": []string{"Go"}}}},
	})
	if _, ok := clean["writingWarnings"]; ok {
		t.Fatalf("clean patch has writingWarnings: %v", clean["writingWarnings"])
	}
}

func TestMCPWriteNeverBlockedByWording(t *testing.T) {
	h := newWritingHarness(t)
	doc := h.seedResume(t, "Built REST APIs")
	s := h.authed(t)

	content := resumeWith("Passionate, results-driven team player")
	content["personalInfo"].(map[string]any)["summary"] = "Năng động, tận tâm, chịu được áp lực."
	out := callJSON(t, s, "update_document_content", map[string]any{
		"documentId":        doc.ID.String(),
		"expectedUpdatedAt": doc.UpdatedAt.UTC().Format(time.RFC3339Nano),
		"content":           content,
	})
	if len(warningsOf(t, out)) == 0 {
		t.Fatal("buzzword-heavy update returned no writingWarnings")
	}

	created := callJSON(t, s, "create_document", map[string]any{
		"docType": "cover_letter",
		"title":   "Letter",
		"content": map[string]any{
			"sender":     map[string]any{"fullName": "Alex Mercer"},
			"recipient":  map[string]any{},
			"paragraphs": []string{"I am a passionate, results-driven team player."},
		},
	})
	if _, ok := created["writingWarnings"]; ok {
		t.Fatalf("cover letter create has writingWarnings: %v", created["writingWarnings"])
	}

	resume := callJSON(t, s, "create_document", map[string]any{
		"title":   "New CV",
		"content": resumeWith("Passionate builder"),
	})
	if len(warningsOf(t, resume)) != 1 {
		t.Fatalf("resume create warnings = %v", resume["writingWarnings"])
	}
}

func TestMCPPromptsIncludeWritingRules(t *testing.T) {
	h := newWritingHarness(t)
	s := h.authed(t)
	for name, args := range map[string]map[string]string{
		"tailor_resume_to_jd": {"documentId": uuid.NewString(), "jobDescription": "Go engineer"},
		"write_cover_letter":  {"resumeId": uuid.NewString(), "company": "Acme", "roleTitle": "Engineer", "jobDescription": "Go"},
	} {
		res, err := s.GetPrompt(context.Background(), &mcp.GetPromptParams{Name: name, Arguments: args})
		if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if text := res.Messages[0].Content.(*mcp.TextContent).Text; !strings.Contains(text, "R1") {
			t.Errorf("%s prompt lacks the writing rules", name)
		}
	}
}

func TestMCPAnalyzeATSReturnsWritingFindings(t *testing.T) {
	h := newWritingHarness(t)
	out := callJSON(t, h.connect(t, ""), "analyze_ats", map[string]any{"content": resumeWith("Passionate builder")})
	findings, ok := out["writingFindings"].([]any)
	if !ok || len(findings) != 1 {
		t.Fatalf("writingFindings = %v", out["writingFindings"])
	}
}

func TestMCPPatchSucceedsWithoutWarningsWhenPreReadFails(t *testing.T) {
	h := newWritingHarness(t)
	doc := h.seedResume(t, "Built REST APIs")
	s := h.authed(t)

	h.repo.failGet = true
	out := callJSON(t, s, "patch_document_content", map[string]any{
		"documentId":        doc.ID.String(),
		"expectedUpdatedAt": doc.UpdatedAt.UTC().Format(time.RFC3339Nano),
		"patch":             map[string]any{"experience": []any{experienceEntry("Passionate builder")}},
	})
	h.repo.failGet = false
	if _, ok := out["writingWarnings"]; ok {
		t.Fatalf("expected no writingWarnings when the pre-read fails, got %v", out["writingWarnings"])
	}
	saved, err := h.docSvc.Get(context.Background(), h.userID, doc.ID)
	if err != nil || !strings.Contains(string(saved.Content), "Passionate builder") {
		t.Fatalf("patch was not saved: err=%v", err)
	}
}
