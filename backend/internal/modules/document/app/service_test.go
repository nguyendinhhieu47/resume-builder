package app

import (
	"context"
	"testing"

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
}

func (r *memDocRepo) ListByUser(context.Context, uuid.UUID, bool) ([]domain.Document, error) {
	return nil, nil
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
	r.docs[doc.ID] = doc
	return doc, nil
}
func (r *memDocRepo) Save(_ context.Context, doc domain.Document) (domain.Document, error) {
	r.docs[doc.ID] = doc
	return doc, nil
}
func (r *memDocRepo) SoftDelete(context.Context, uuid.UUID, uuid.UUID) error { return nil }
func (r *memDocRepo) Restore(context.Context, uuid.UUID, uuid.UUID) (domain.Document, error) {
	return domain.Document{}, nil
}
func (r *memDocRepo) GetPublicBySlug(_ context.Context, _, slug string) (domain.Document, error) {
	for _, d := range r.docs {
		if d.Slug == slug && d.IsPublic {
			return d, nil
		}
	}
	return domain.Document{}, errs.NotFound("NOT_FOUND", "not found")
}
func (r *memDocRepo) IncrementViewCount(_ context.Context, docID uuid.UUID) error {
	d := r.docs[docID]
	d.ViewCount++
	r.docs[docID] = d
	return nil
}

type noopVerRepo struct{}

func (noopVerRepo) Create(context.Context, domain.DocumentVersion) (domain.DocumentVersion, error) {
	return domain.DocumentVersion{}, nil
}
func (noopVerRepo) ListByDocument(context.Context, uuid.UUID) ([]domain.DocumentVersion, error) {
	return nil, nil
}
func (noopVerRepo) GetByID(context.Context, uuid.UUID, uuid.UUID) (domain.DocumentVersion, error) {
	return domain.DocumentVersion{}, nil
}

func TestDocumentUpdateAndProtectedPublicShare(t *testing.T) {
	repo := &memDocRepo{docs: make(map[uuid.UUID]domain.Document)}
	svc := NewService(uow.Noop{}, repo, noopVerRepo{}, stubHasher{})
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
