package app

import (
	"context"
	"testing"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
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

// scopedOwnerChecker owns every document but records ownership checks made
// outside the caller's user scope.
type scopedOwnerChecker struct{ outsideScope int }

func (c *scopedOwnerChecker) IsDocumentOwnedBy(ctx context.Context, userID, _ uuid.UUID) (bool, error) {
	if scoped, ok := ctx.Value(scopedUserKey{}).(uuid.UUID); !ok || scoped != userID {
		c.outsideScope++
	}
	return true, nil
}

func TestService_UserMethodsRunInUserScope(t *testing.T) {
	ctx := context.Background()
	uid := uuid.New()
	resumeID := uuid.New()
	company := "Globex"

	cases := map[string]func(svc *Service, appID uuid.UUID) error{
		"List": func(svc *Service, _ uuid.UUID) error { _, err := svc.List(ctx, uid); return err },
		"Create": func(svc *Service, _ uuid.UUID) error {
			_, err := svc.Create(ctx, domain.NewApplicationParams{UserID: uid, ResumeID: &resumeID, Company: "Acme", Position: "Dev"}, false)
			return err
		},
		"Create as guest": func(svc *Service, _ uuid.UUID) error {
			_, err := svc.Create(ctx, domain.NewApplicationParams{UserID: uid, ResumeID: &resumeID, Company: "Acme", Position: "Dev"}, true)
			return err
		},
		"Update": func(svc *Service, appID uuid.UUID) error {
			_, err := svc.Update(ctx, uid, appID, domain.ApplicationPatch{ResumeID: domain.To(&resumeID), Company: &company})
			return err
		},
		"Delete": func(svc *Service, appID uuid.UUID) error { return svc.Delete(ctx, uid, appID) },
	}
	for name, call := range cases {
		t.Run(name, func(t *testing.T) {
			repo := &memAppRepo{apps: make(map[uuid.UUID]domain.JobApplication)}
			app, err := repo.Create(ctx, domain.JobApplication{UserID: uid, Company: "Acme", Position: "Dev", Status: "saved"})
			if err != nil {
				t.Fatal(err)
			}
			tx := &scopeUoW{}
			owner := &scopedOwnerChecker{}
			svc := NewService(tx, repo, owner)
			if err := call(svc, app.ID); err != nil {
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
			if owner.outsideScope != 0 {
				t.Fatalf("%s checked document ownership %d times outside the user scope", name, owner.outsideScope)
			}
		})
	}
}
