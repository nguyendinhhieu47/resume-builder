package app

import (
	"context"
	"errors"
	"reflect"
	"testing"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

// stubConfirmation answers the email confirmation port.
type stubConfirmation struct {
	required bool
	err      error
	asked    int
}

func (s *stubConfirmation) EmailConfirmationRequired(context.Context, uuid.UUID) (bool, error) {
	s.asked++
	return s.required, s.err
}

func publishFixture(t *testing.T, confirmation domain.EmailConfirmation, public bool) (*Service, *memDocRepo, *memVerRepo, domain.Document) {
	t.Helper()
	repo := &memDocRepo{docs: make(map[uuid.UUID]domain.Document)}
	versions := &memVerRepo{}
	svc := NewService(uow.Noop{}, repo, versions, stubHasher{}).WithEmailConfirmation(confirmation)
	doc, err := svc.Create(context.Background(), domain.NewDocumentParams{UserID: uuid.New(), Title: "CV", Slug: "cv"})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	doc.IsPublic = public
	repo.docs[doc.ID] = doc
	return svc, repo, versions, doc
}

func ptr[T any](v T) *T { return &v }

func wantCode(t *testing.T, err error, kind errs.Kind, code string) {
	t.Helper()
	appErr, ok := errs.As(err)
	if !ok || appErr.Kind != kind || appErr.Code != code {
		t.Fatalf("err = %v, want %s", err, code)
	}
}

func TestUpdate_UnconfirmedEmailCannotPublish(t *testing.T) {
	confirmation := &stubConfirmation{required: true}
	svc, repo, _, doc := publishFixture(t, confirmation, false)

	_, err := svc.Update(context.Background(), doc.UserID, doc.ID, UpdateCommand{
		Title: ptr("Renamed"), IsPublic: ptr(true), SharePassword: ptr("secret"),
	})
	wantCode(t, err, errs.KindForbidden, "EMAIL_NOT_VERIFIED")
	if got := repo.docs[doc.ID]; got.IsPublic || got.Title != "CV" || got.HasSharePassword() {
		t.Fatalf("document changed by a refused update: %+v", got)
	}
}

func TestUpdate_UnconfirmedEmailKeepsOtherEdits(t *testing.T) {
	for name, tc := range map[string]struct {
		public bool
		cmd    UpdateCommand
	}{
		"new password and slug on a public document": {true, UpdateCommand{IsPublic: ptr(true), SharePassword: ptr("secret"), Slug: ptr("new-slug")}},
		"public to private":                          {true, UpdateCommand{IsPublic: ptr(false)}},
		"edit of a private document":                 {false, UpdateCommand{Title: ptr("Renamed"), IsPublic: ptr(false)}},
		"edit without isPublic":                      {false, UpdateCommand{Title: ptr("Renamed"), Slug: ptr("new-slug")}},
	} {
		t.Run(name, func(t *testing.T) {
			confirmation := &stubConfirmation{required: true}
			svc, repo, _, doc := publishFixture(t, confirmation, tc.public)
			updated, err := svc.Update(context.Background(), doc.UserID, doc.ID, tc.cmd)
			if err != nil {
				t.Fatalf("update: %v", err)
			}
			// What the command names is changed, and nothing else.
			want := doc
			if tc.cmd.Title != nil {
				want.Title = *tc.cmd.Title
			}
			if tc.cmd.Slug != nil {
				want.Slug = *tc.cmd.Slug
			}
			if tc.cmd.IsPublic != nil {
				want.IsPublic = *tc.cmd.IsPublic
			}
			if tc.cmd.SharePassword != nil {
				want.SharePasswordHash = ptr("pw:" + *tc.cmd.SharePassword)
			}
			for where, got := range map[string]domain.Document{"answered": updated, "stored": repo.docs[doc.ID]} {
				got.UpdatedAt = want.UpdatedAt
				if !reflect.DeepEqual(got, want) {
					t.Fatalf("%s %+v, want %+v", where, got, want)
				}
			}
			if asks := tc.cmd.IsPublic != nil && *tc.cmd.IsPublic; (confirmation.asked > 0) != asks {
				t.Fatalf("port asked %d times", confirmation.asked)
			}
		})
	}
}

// The port answers false for a confirmed account and when email is off.
func TestUpdate_PublishesWhenConfirmationNotRequired(t *testing.T) {
	svc, _, _, doc := publishFixture(t, &stubConfirmation{}, false)
	updated, err := svc.Update(context.Background(), doc.UserID, doc.ID, UpdateCommand{IsPublic: ptr(true)})
	if err != nil || !updated.IsPublic {
		t.Fatalf("update = %v, %v", updated.IsPublic, err)
	}
}

func TestUpdate_ConfirmationFailureLeavesDocumentPrivate(t *testing.T) {
	failure := errors.New("database down")
	svc, repo, versions, doc := publishFixture(t, &stubConfirmation{err: failure}, false)
	_, _, err := svc.UpdateWithSnapshot(context.Background(), doc.UserID, doc.ID, UpdateCommand{
		IsPublic: ptr(true), AutoSnapshotLabel: ptr("before"),
	})
	if !errors.Is(err, failure) {
		t.Fatalf("err = %v", err)
	}
	if repo.docs[doc.ID].IsPublic || repo.lockedReads != 0 || len(versions.created) != 0 {
		t.Fatalf("the port must be asked before the transaction")
	}
}

func TestUpdate_GuestRefusalIsUnchanged(t *testing.T) {
	confirmation := &stubConfirmation{required: true}
	svc, _, _, doc := publishFixture(t, confirmation, false)
	_, err := svc.Update(context.Background(), doc.UserID, doc.ID, UpdateCommand{IsPublic: ptr(true), IsGuest: true})
	wantCode(t, err, errs.KindForbidden, "GUEST_PUBLIC_SHARE_FORBIDDEN")
	if confirmation.asked != 0 {
		t.Fatalf("port asked for a guest")
	}
}

// Updating is the only way to publish: what creates a document makes it private.
func TestNewDocumentsArePrivate(t *testing.T) {
	ctx := context.Background()
	svc, _, _, source := publishFixture(t, &stubConfirmation{required: true}, true)

	duplicate, err := svc.Duplicate(ctx, source.UserID, source.ID)
	if err != nil || duplicate.IsPublic {
		t.Fatalf("duplicate of a public document: public=%v err=%v", duplicate.IsPublic, err)
	}
	imported, err := svc.BulkImport(ctx, source.UserID, false, []domain.NewDocumentParams{{Title: "Imported"}})
	if err != nil || len(imported) != 1 || imported[0].IsPublic {
		t.Fatalf("import = %+v, %v", imported, err)
	}
}

// A version from when the document was public must not publish it again.
func TestRestoreVersion_KeepsADocumentPrivate(t *testing.T) {
	ctx := context.Background()
	svc, repo, versions, doc := publishFixture(t, &stubConfirmation{required: true}, true)
	doc.TemplateID = "from-the-version"
	repo.docs[doc.ID] = doc
	version, err := svc.CreateVersion(ctx, doc.UserID, doc.ID, ptr("while public"))
	if err != nil {
		t.Fatal(err)
	}
	doc.IsPublic, doc.TemplateID = false, "now"
	repo.docs[doc.ID] = doc

	restored, snapshotID, err := svc.RestoreVersion(ctx, doc.UserID, doc.ID, version.ID, ptr("before"))
	if err != nil || snapshotID == nil || len(versions.created) != 2 {
		t.Fatalf("restore: %v, snapshot %v", err, snapshotID)
	}
	if restored.TemplateID != "from-the-version" || restored.IsPublic || repo.docs[doc.ID].IsPublic {
		t.Fatalf("restored = %+v", restored)
	}
}

func TestGetPublic_FormerUsername(t *testing.T) {
	ctx := context.Background()
	svc, repo, _, doc := publishFixture(t, &stubConfirmation{}, true)
	doc.SharePasswordHash = ptr("pw:secret")
	repo.docs[doc.ID] = doc
	repo.owner, repo.former = "new-name", "old-name"

	// Answered before any password is asked, and it counts no view.
	for _, password := range []string{"", "wrong", "secret"} {
		_, err := svc.GetPublic(ctx, "old-name", "cv", password)
		wantCode(t, err, errs.KindNotFound, "USERNAME_CHANGED")
		if appErr, _ := errs.As(err); appErr.Meta["username"] != "new-name" || len(appErr.Meta) != 1 {
			t.Fatalf("meta = %v", appErr.Meta)
		}
	}
	if repo.docs[doc.ID].ViewCount != 0 {
		t.Fatalf("view counted for a former name")
	}

	_, err := svc.GetPublic(ctx, "old-name", "unknown", "")
	wantCode(t, err, errs.KindNotFound, "NOT_FOUND")
	_, err = svc.GetPublic(ctx, "nobody", "cv", "")
	wantCode(t, err, errs.KindNotFound, "NOT_FOUND")
}
