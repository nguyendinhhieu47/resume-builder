package app

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

type stubHasher struct{}

func (stubHasher) Hash(raw string) (string, error) { return "pw:" + raw, nil }
func (stubHasher) Compare(hashed, raw string) bool { return hashed == "pw:"+raw }

type memDocRepo struct {
	docs        map[uuid.UUID]domain.Document
	lockedReads int
	// owner is the username the documents are served under, and former a name
	// the owner had; empty owner serves any name.
	owner, former string
}

func (r *memDocRepo) ListByUser(_ context.Context, userID uuid.UUID, _ bool) ([]domain.Document, error) {
	var out []domain.Document
	for _, d := range r.docs {
		if d.UserID == userID && d.DeletedAt == nil {
			out = append(out, d)
		}
	}
	return out, nil
}
func (r *memDocRepo) ListSummariesByUser(ctx context.Context, userID uuid.UUID, includeTrashed bool) ([]domain.Document, error) {
	docs, _ := r.ListByUser(ctx, userID, includeTrashed)
	for i := range docs {
		docs[i].Content = nil
		docs[i].DesignConfig = nil
	}
	return docs, nil
}
func (r *memDocRepo) CountActiveByUser(_ context.Context, userID uuid.UUID) (int, error) {
	c := 0
	for _, d := range r.docs {
		if d.UserID == userID && d.DeletedAt == nil {
			c++
		}
	}
	return c, nil
}
func (r *memDocRepo) CountByUser(_ context.Context, userID uuid.UUID) (active, stored int, err error) {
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
func (r *memDocRepo) GetLatestActiveResume(context.Context, uuid.UUID) (domain.Document, error) {
	return domain.Document{}, errs.NotFound("NOT_FOUND", "none")
}
func (r *memDocRepo) GetByID(_ context.Context, userID, docID uuid.UUID) (domain.Document, error) {
	d, ok := r.docs[docID]
	if !ok || d.UserID != userID {
		return domain.Document{}, errs.NotFound("NOT_FOUND", "not found")
	}
	return d, nil
}
func (r *memDocRepo) GetByIDForUpdate(ctx context.Context, userID, docID uuid.UUID) (domain.Document, error) {
	r.lockedReads++
	return r.GetByID(ctx, userID, docID)
}
func (r *memDocRepo) Create(_ context.Context, doc domain.Document) (domain.Document, error) {
	doc.ID = uuid.New()
	doc.UpdatedAt = time.Now().UTC()
	r.docs[doc.ID] = doc
	return doc, nil
}
func (r *memDocRepo) Save(_ context.Context, doc domain.Document) (domain.Document, error) {
	doc.UpdatedAt = time.Now().UTC()
	r.docs[doc.ID] = doc
	return doc, nil
}
func (r *memDocRepo) SoftDelete(context.Context, uuid.UUID, uuid.UUID) error { return nil }
func (r *memDocRepo) Restore(context.Context, uuid.UUID, uuid.UUID) (domain.Document, error) {
	return domain.Document{}, nil
}
func (r *memDocRepo) TransferOwnership(_ context.Context, fromUserID, toUserID uuid.UUID) error {
	for id, d := range r.docs {
		if d.UserID == fromUserID {
			d.UserID = toUserID
			r.docs[id] = d
		}
	}
	return nil
}
func (r *memDocRepo) GetPublicBySlug(_ context.Context, username, slug string) (domain.Document, error) {
	for _, d := range r.docs {
		if d.Slug == slug && d.IsPublic && (r.owner == "" || username == r.owner) {
			return d, nil
		}
	}
	return domain.Document{}, errs.NotFound("NOT_FOUND", "not found")
}
func (r *memDocRepo) CurrentUsernameForPublicDocument(_ context.Context, formerUsername, slug string) (string, error) {
	for _, d := range r.docs {
		if d.Slug == slug && d.IsPublic && formerUsername == r.former {
			return r.owner, nil
		}
	}
	return "", errs.NotFound("NOT_FOUND", "not found")
}
func (r *memDocRepo) IncrementViewCount(_ context.Context, docID uuid.UUID) error {
	d := r.docs[docID]
	d.ViewCount++
	r.docs[docID] = d
	return nil
}

type memVerRepo struct {
	created []domain.DocumentVersion
	pruned  []int
}

func (r *memVerRepo) Create(_ context.Context, v domain.DocumentVersion) (domain.DocumentVersion, error) {
	v.ID = uuid.New()
	r.created = append(r.created, v)
	return v, nil
}
func (r *memVerRepo) Prune(_ context.Context, _ uuid.UUID, keep int) (int64, error) {
	r.pruned = append(r.pruned, keep)
	return 0, nil
}
func (r *memVerRepo) ListByDocument(context.Context, uuid.UUID) ([]domain.DocumentVersion, error) {
	return r.created, nil
}
func (r *memVerRepo) GetByID(_ context.Context, docID, versionID uuid.UUID) (domain.DocumentVersion, error) {
	for _, v := range r.created {
		if v.DocumentID == docID && v.ID == versionID {
			return v, nil
		}
	}
	return domain.DocumentVersion{}, errs.NotFound("NOT_FOUND", "not found")
}

func TestDocumentUpdateAndProtectedPublicShare(t *testing.T) {
	repo := &memDocRepo{docs: make(map[uuid.UUID]domain.Document)}
	svc := NewService(uow.Noop{}, repo, &memVerRepo{}, stubHasher{})
	uid := uuid.New()

	created, err := svc.Create(context.Background(), domain.NewDocumentParams{
		UserID: uid,
		Title:  "Principal Backend CV",
		Slug:   "principal-backend-cv",
	})
	if err != nil {
		t.Fatalf("create failed: %v", err)
	}

	isPublic := true
	secret := "unlock123"
	score := 92
	updated, err := svc.Update(context.Background(), uid, created.ID, UpdateCommand{
		IsPublic:      &isPublic,
		SharePassword: &secret,
		AtsScore:      &score,
	})
	if err != nil {
		t.Fatalf("update failed: %v", err)
	}
	if repo.lockedReads != 1 {
		t.Fatalf("expected GetByIDForUpdate row lock to be invoked once, got %d", repo.lockedReads)
	}
	if !updated.HasSharePassword() {
		t.Fatal("expected document to require share password")
	}

	// Wrong password must return KindForbidden with document title metadata for the unlock screen.
	_, pubErr := svc.GetPublic(context.Background(), "alex", "principal-backend-cv", "wrong")
	appErr, ok := errs.As(pubErr)
	if !ok || appErr.Kind != errs.KindForbidden || appErr.Code != "PASSWORD_REQUIRED" {
		t.Fatalf("expected PASSWORD_REQUIRED forbidden error, got %v", pubErr)
	}
	if appErr.Meta["title"] != "Principal Backend CV" {
		t.Fatalf("expected title metadata preserved in forbidden error, got %v", appErr.Meta)
	}

	// Correct password unlocks and increments ViewCount.
	unlocked, unlockErr := svc.GetPublic(context.Background(), "alex", "principal-backend-cv", "unlock123")
	if unlockErr != nil {
		t.Fatalf("expected unlock with valid password, got %v", unlockErr)
	}
	if unlocked.ViewCount != 1 {
		t.Fatalf("expected viewCount=1, got %d", unlocked.ViewCount)
	}
}

func TestGuestQuotaPublicForbiddenAndOptimisticSnapshot(t *testing.T) {
	repo := &memDocRepo{docs: make(map[uuid.UUID]domain.Document)}
	vers := &memVerRepo{}
	svc := NewService(uow.Noop{}, repo, vers, stubHasher{})
	guestID := uuid.New()

	var firstDoc domain.Document
	for i := 0; i < GuestMaxDocuments; i++ {
		d, err := svc.Create(context.Background(), domain.NewDocumentParams{
			UserID: guestID,
			Title:  "Guest Resume",
		}, true)
		if err != nil {
			t.Fatalf("guest create #%d failed: %v", i, err)
		}
		if i == 0 {
			firstDoc = d
		}
	}

	if _, err := svc.Create(context.Background(), domain.NewDocumentParams{
		UserID: guestID,
		Title:  "Over Quota",
	}, true); !errs.IsKind(err, errs.KindForbidden) {
		t.Fatalf("expected KindForbidden for guest quota exceeded, got %v", err)
	}

	pub := true
	if _, err := svc.Update(context.Background(), guestID, firstDoc.ID, UpdateCommand{
		IsPublic: &pub,
		IsGuest:  true,
	}); !errs.IsKind(err, errs.KindForbidden) {
		t.Fatalf("expected KindForbidden for guest public share, got %v", err)
	}

	stale := firstDoc.UpdatedAt.Add(-time.Minute)
	newTitle := "Updated Title"
	if _, _, err := svc.UpdateWithSnapshot(context.Background(), guestID, firstDoc.ID, UpdateCommand{
		Title:             &newTitle,
		ExpectedUpdatedAt: &stale,
	}); !errs.IsKind(err, errs.KindConflict) {
		t.Fatalf("expected KindConflict for stale expectedUpdatedAt, got %v", err)
	}

	label := "Before MCP: claude-code"
	updated, snapID, err := svc.UpdateWithSnapshot(context.Background(), guestID, firstDoc.ID, UpdateCommand{
		Title:             &newTitle,
		ExpectedUpdatedAt: &firstDoc.UpdatedAt,
		AutoSnapshotLabel: &label,
	})
	if err != nil {
		t.Fatalf("expected UpdateWithSnapshot to succeed, got %v", err)
	}
	if snapID == nil || len(vers.created) != 1 {
		t.Fatalf("expected 1 snapshot created, got snapID=%v len=%d", snapID, len(vers.created))
	}
	if updated.Title != newTitle {
		t.Fatalf("expected updated title %q, got %q", newTitle, updated.Title)
	}
}

func TestDocumentContentPatchMergesWithoutOverwritingManualEdits(t *testing.T) {
	repo := &memDocRepo{docs: make(map[uuid.UUID]domain.Document)}
	vers := &memVerRepo{}
	svc := NewService(uow.Noop{}, repo, vers, stubHasher{})
	uid := uuid.New()

	initialContent := json.RawMessage(`{
		"personalInfo": {
			"fullName": "Nguyen Dinh Hieu",
			"title": "Backend Developer",
			"email": "hieu@example.com",
			"phone": "0819530009"
		},
		"experience": [
			{
				"id": "00000000-0000-4000-8000-000000000001",
				"company": "FPT Software",
				"position": "Backend Developer",
				"startDate": "2025-06-01",
				"endDate": null,
				"highlights": ["Built manual edit bullet"]
			}
		],
		"education": [],
		"skills": [{"name": "Languages", "keywords": ["PHP"]}],
		"projects": []
	}`)

	created, err := svc.Create(context.Background(), domain.NewDocumentParams{
		UserID:  uid,
		Title:   "Hieu CV",
		Content: initialContent,
	})
	if err != nil {
		t.Fatalf("create failed: %v", err)
	}

	// Patch only skills and personalInfo.phone — manual experience & email must remain intact.
	patched, _, err := svc.UpdateWithSnapshot(context.Background(), uid, created.ID, UpdateCommand{
		ContentPatch:      json.RawMessage(`{"personalInfo":{"phone":"+84 819 530 009"},"skills":[{"name":"Languages","keywords":["Golang","Java"]}]}`),
		ExpectedUpdatedAt: &created.UpdatedAt,
	})
	if err != nil {
		t.Fatalf("content patch failed: %v", err)
	}

	var parsed struct {
		PersonalInfo map[string]any   `json:"personalInfo"`
		Experience   []map[string]any `json:"experience"`
		Skills       []map[string]any `json:"skills"`
	}
	if unmarshalErr := json.Unmarshal(patched.Content, &parsed); unmarshalErr != nil {
		t.Fatalf("unmarshal patched content: %v", unmarshalErr)
	}
	if parsed.PersonalInfo["email"] != "hieu@example.com" || parsed.PersonalInfo["phone"] != "+84 819 530 009" {
		t.Fatalf("expected merged personalInfo preserving email and updating phone, got %+v", parsed.PersonalInfo)
	}
	if len(parsed.Experience) != 1 || parsed.Experience[0]["company"] != "FPT Software" {
		t.Fatalf("expected untouched experience preserved, got %+v", parsed.Experience)
	}
	if len(parsed.Skills) != 1 || parsed.Skills[0]["name"] != "Languages" {
		t.Fatalf("expected patched skills, got %+v", parsed.Skills)
	}

	// Schema validation rejects invalid email in ContentPatch.
	if _, _, badErr := svc.UpdateWithSnapshot(context.Background(), uid, created.ID, UpdateCommand{
		ContentPatch:      json.RawMessage(`{"personalInfo":{"email":"not-an-email"}}`),
		ExpectedUpdatedAt: &patched.UpdatedAt,
	}); !errs.IsKind(badErr, errs.KindValidation) {
		t.Fatalf("expected KindValidation for invalid patched email, got %v", badErr)
	}

	// Stale ExpectedUpdatedAt returns KindConflict containing server timestamp hint.
	stale := patched.UpdatedAt.Add(-time.Second)
	_, _, conflictErr := svc.UpdateWithSnapshot(context.Background(), uid, created.ID, UpdateCommand{
		ContentPatch:      json.RawMessage(`{"skills":[]}`),
		ExpectedUpdatedAt: &stale,
	})
	if !errs.IsKind(conflictErr, errs.KindConflict) {
		t.Fatalf("expected KindConflict for stale patch, got %v", conflictErr)
	}
	if !strings.Contains(conflictErr.Error(), "get_document") {
		t.Fatalf("expected conflict message to mention get_document, got %v", conflictErr)
	}
}

func TestDocumentLinkedResumeOwnershipAndSharePasswordLimit(t *testing.T) {
	repo := &memDocRepo{docs: make(map[uuid.UUID]domain.Document)}
	svc := NewService(uow.Noop{}, repo, &memVerRepo{}, stubHasher{})
	ownerA := uuid.New()
	ownerB := uuid.New()

	resumeA, err := svc.Create(context.Background(), domain.NewDocumentParams{
		UserID: ownerA,
		Title:  "Owner A CV",
	})
	if err != nil {
		t.Fatalf("create ownerA doc: %v", err)
	}

	if _, clErr := svc.Create(context.Background(), domain.NewDocumentParams{
		UserID:         ownerB,
		DocType:        string(domain.DocTypeCoverLetter),
		LinkedResumeID: &resumeA.ID,
		Title:          "Cross-user Cover Letter",
	}); !errs.IsKind(clErr, errs.KindNotFound) {
		t.Fatalf("expected KindNotFound when linking another user's resume, got %v", clErr)
	}

	tooLong := strings.Repeat("x", 73)
	if _, _, pwErr := svc.UpdateWithSnapshot(context.Background(), ownerA, resumeA.ID, UpdateCommand{
		SharePassword: &tooLong,
	}); !errs.IsKind(pwErr, errs.KindValidation) {
		t.Fatalf("expected KindValidation for >72 byte share password, got %v", pwErr)
	}
}

func TestCreateVersion_PrunesBeyondLimit(t *testing.T) {
	repo := &memDocRepo{docs: make(map[uuid.UUID]domain.Document)}
	vers := &memVerRepo{}
	svc := NewService(uow.Noop{}, repo, vers, stubHasher{})
	uid := uuid.New()
	doc, err := svc.Create(context.Background(), domain.NewDocumentParams{UserID: uid, Title: "CV"})
	if err != nil {
		t.Fatalf("create failed: %v", err)
	}
	if _, err := svc.CreateVersion(context.Background(), uid, doc.ID, nil); err != nil {
		t.Fatalf("create version failed: %v", err)
	}
	if domain.MaxVersionsPerDocument != 50 {
		t.Fatalf("MaxVersionsPerDocument = %d, want 50", domain.MaxVersionsPerDocument)
	}
	if len(vers.pruned) != 1 || vers.pruned[0] != domain.MaxVersionsPerDocument {
		t.Fatalf("pruned = %v, want one call with keep=%d", vers.pruned, domain.MaxVersionsPerDocument)
	}

	label := "auto"
	if _, _, err := svc.UpdateWithSnapshot(context.Background(), uid, doc.ID, UpdateCommand{AutoSnapshotLabel: &label}); err != nil {
		t.Fatalf("update with snapshot failed: %v", err)
	}
	if len(vers.pruned) != 2 {
		t.Fatalf("auto snapshot must prune too, prune calls = %d, want 2", len(vers.pruned))
	}
}

// What a guest deletes still takes up space.
func TestGuestQuota_CountsTheTrash(t *testing.T) {
	repo := &memDocRepo{docs: map[uuid.UUID]domain.Document{}}
	svc := NewService(uow.Noop{}, repo, nil, stubHasher{})
	guest, gone := uuid.New(), time.Now()
	trash := func(n int) {
		for range n {
			id := uuid.New()
			repo.docs[id] = domain.Document{ID: id, UserID: guest, DeletedAt: &gone}
		}
	}
	trash(GuestMaxStored - 1)
	first, err := svc.Create(t.Context(), domain.NewDocumentParams{UserID: guest}, true)
	if err != nil {
		t.Fatalf("with room for one: %v", err)
	}
	_, createErr := svc.Create(t.Context(), domain.NewDocumentParams{UserID: guest}, true)
	_, copyErr := svc.Duplicate(t.Context(), guest, first.ID, true)
	for name, err := range map[string]error{"create": createErr, "duplicate": copyErr} {
		if e, ok := errs.As(err); !ok || e.Code != "GUEST_QUOTA_EXCEEDED" {
			t.Errorf("%s over the limit: %v", name, err)
		}
	}
	if got, err := svc.BulkImport(t.Context(), guest, true, make([]domain.NewDocumentParams, 2)); err != nil || len(got) != 0 {
		t.Errorf("import over the limit = %d, %v", len(got), err)
	}
	if _, err := svc.Create(t.Context(), domain.NewDocumentParams{UserID: guest}); err != nil {
		t.Errorf("a registered user is limited: %v", err)
	}
}

func TestDesignPatch_KeepsTheOtherSettings(t *testing.T) {
	user, id := uuid.New(), uuid.New()
	repo := &memDocRepo{docs: map[uuid.UUID]domain.Document{id: {
		ID: id, UserID: user, TemplateID: "tech-minimal", Content: json.RawMessage(`{}`),
		DesignConfig: json.RawMessage(`{"primaryColor":"#111111","sectionOrder":["skills"]}`),
	}}}
	svc := NewService(uow.Noop{}, repo, nil, stubHasher{})
	updated, err := svc.Update(t.Context(), user, id, UpdateCommand{DesignPatch: json.RawMessage(`{"marginMm":12}`)})
	if err != nil {
		t.Fatal(err)
	}
	if want := `{"marginMm":12,"primaryColor":"#111111","sectionOrder":["skills"]}`; string(updated.DesignConfig) != want {
		t.Errorf("design = %s, want %s", updated.DesignConfig, want)
	}
}
