package app

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// scopeUoW records every user scope a use case opens and counts transactions
// opened outside one.
type scopeUoW struct {
	users    []uuid.UUID
	unscoped int
}

type scopedUserKey struct{}

func (u *scopeUoW) WithinTransaction(ctx context.Context, fn func(ctx context.Context) error) error {
	if _, ok := ctx.Value(scopedUserKey{}).(uuid.UUID); !ok {
		u.unscoped++
	}
	return fn(ctx)
}

func (u *scopeUoW) WithinUserTransaction(ctx context.Context, userID uuid.UUID, fn func(ctx context.Context) error) error {
	u.users = append(u.users, userID)
	return fn(context.WithValue(ctx, scopedUserKey{}, userID))
}

func TestService_UserMethodsRunInUserScope(t *testing.T) {
	ctx := context.Background()
	uid := uuid.New()
	title := "Renamed"
	label := "v"

	cases := map[string]func(svc *Service, docID, versionID uuid.UUID) error{
		"GetActiveResume": func(svc *Service, _, _ uuid.UUID) error {
			_, err := svc.GetActiveResume(ctx, uid)
			if errs.IsKind(err, errs.KindNotFound) {
				return nil
			}
			return err
		},
		"List":          func(svc *Service, _, _ uuid.UUID) error { _, err := svc.List(ctx, uid, false); return err },
		"ListSummaries": func(svc *Service, _, _ uuid.UUID) error { _, err := svc.ListSummaries(ctx, uid, true); return err },
		"Create": func(svc *Service, _, _ uuid.UUID) error {
			_, err := svc.Create(ctx, domain.NewDocumentParams{UserID: uid, Title: "New"}, false)
			return err
		},
		"Create as guest": func(svc *Service, _, _ uuid.UUID) error {
			_, err := svc.Create(ctx, domain.NewDocumentParams{UserID: uid, Title: "New"}, true)
			return err
		},
		"Get": func(svc *Service, docID, _ uuid.UUID) error { _, err := svc.Get(ctx, uid, docID); return err },
		"Update": func(svc *Service, docID, _ uuid.UUID) error {
			_, err := svc.Update(ctx, uid, docID, UpdateCommand{Title: &title})
			return err
		},
		"SoftDelete": func(svc *Service, docID, _ uuid.UUID) error { return svc.SoftDelete(ctx, uid, docID) },
		"Restore": func(svc *Service, docID, _ uuid.UUID) error {
			_, err := svc.Restore(ctx, uid, docID, false)
			return err
		},
		"Restore as guest": func(svc *Service, docID, _ uuid.UUID) error {
			_, err := svc.Restore(ctx, uid, docID, true)
			return err
		},
		"Duplicate": func(svc *Service, docID, _ uuid.UUID) error {
			_, err := svc.Duplicate(ctx, uid, docID, false)
			return err
		},
		"ListVersions": func(svc *Service, docID, _ uuid.UUID) error {
			_, err := svc.ListVersions(ctx, uid, docID)
			return err
		},
		"GetVersion": func(svc *Service, docID, versionID uuid.UUID) error {
			_, err := svc.GetVersion(ctx, uid, docID, versionID)
			return err
		},
		"CreateVersion": func(svc *Service, docID, _ uuid.UUID) error {
			_, err := svc.CreateVersion(ctx, uid, docID, &label)
			return err
		},
		"RestoreVersion": func(svc *Service, docID, versionID uuid.UUID) error {
			_, _, err := svc.RestoreVersion(ctx, uid, docID, versionID, &label)
			return err
		},
	}
	for name, call := range cases {
		t.Run(name, func(t *testing.T) {
			repo := &memDocRepo{docs: make(map[uuid.UUID]domain.Document)}
			doc, err := repo.Create(ctx, domain.Document{UserID: uid, DocType: domain.DocTypeResume, Title: "CV", Slug: "cv"})
			if err != nil {
				t.Fatal(err)
			}
			tx := &scopeUoW{}
			version := domain.DocumentVersion{ID: uuid.New(), DocumentID: doc.ID}
			svc := NewService(tx, repo, &memVerRepo{created: []domain.DocumentVersion{version}}, stubHasher{}, confirmed)
			if err := call(svc, doc.ID, version.ID); err != nil {
				t.Fatalf("%s: %v", name, err)
			}
			if len(tx.users) == 0 {
				t.Fatalf("%s opened no user scope", name)
			}
			for _, u := range tx.users {
				if u != uid {
					t.Fatalf("%s scoped to %s, want %s", name, u, uid)
				}
			}
			if tx.unscoped != 0 {
				t.Fatalf("%s opened %d unscoped transactions", name, tx.unscoped)
			}
		})
	}
}

func TestService_GetPublicStaysUnscoped(t *testing.T) {
	repo := &memDocRepo{docs: make(map[uuid.UUID]domain.Document)}
	if _, err := repo.Create(context.Background(), domain.Document{UserID: uuid.New(), Slug: "cv", IsPublic: true}); err != nil {
		t.Fatal(err)
	}
	tx := &scopeUoW{}
	svc := NewService(tx, repo, &memVerRepo{}, stubHasher{}, confirmed)
	if _, err := svc.GetPublic(context.Background(), "owner", "cv", ""); err != nil {
		t.Fatalf("GetPublic: %v", err)
	}
	if len(tx.users) != 0 {
		t.Fatalf("GetPublic opened user scopes %v; the public share read is a system path", tx.users)
	}
}
