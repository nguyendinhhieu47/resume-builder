package app

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/domain"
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
	docID := uuid.New()

	cases := map[string]func(svc *Service, tokenID uuid.UUID) error{
		"CreatePairing": func(svc *Service, _ uuid.UUID) error {
			_, err := svc.CreatePairing(ctx, uid, false, CreatePairingCommand{Name: "Claude", DocumentID: &docID})
			return err
		},
		"CreatePairing as guest": func(svc *Service, _ uuid.UUID) error {
			_, err := svc.CreatePairing(ctx, uid, true, CreatePairingCommand{Name: "Claude", DocumentID: &docID})
			return err
		},
		"ListPairings": func(svc *Service, _ uuid.UUID) error { _, err := svc.ListPairings(ctx, uid); return err },
		"CreatePAT": func(svc *Service, _ uuid.UUID) error {
			_, err := svc.CreatePAT(ctx, uid, false, CreatePATCommand{Name: "Laptop"})
			return err
		},
		"ListPATs":    func(svc *Service, _ uuid.UUID) error { _, err := svc.ListPATs(ctx, uid); return err },
		"RevokeToken": func(svc *Service, tokenID uuid.UUID) error { return svc.RevokeToken(ctx, uid, tokenID) },
		"RecordAudit": func(svc *Service, tokenID uuid.UUID) error {
			svc.RecordAudit(ctx, domain.AuditLog{UserID: uid, TokenID: &tokenID, ToolName: "get_document"})
			return nil
		},
		"ListAuditLogs": func(svc *Service, _ uuid.UUID) error { _, err := svc.ListAuditLogs(ctx, uid, 10); return err },
		"ListAuditLogsSince": func(svc *Service, _ uuid.UUID) error {
			_, err := svc.ListAuditLogsSince(ctx, uid, time.Now().Add(-time.Hour), 10)
			return err
		},
	}
	for name, call := range cases {
		t.Run(name, func(t *testing.T) {
			repo := newMemAgentTokenRepo()
			tok, err := repo.Create(ctx, domain.AgentToken{UserID: uid, Kind: domain.KindPAT, Name: "existing"})
			if err != nil {
				t.Fatal(err)
			}
			tx := &scopeUoW{}
			owner := &scopedOwnerChecker{}
			svc := NewService(tx, repo, &memAuditRepo{}, owner)
			if err := call(svc, tok.ID); err != nil {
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

// TestService_TokenAuthStaysUnscoped: authenticating a bearer token happens
// before any user is known, so it must not open a user scope.
func TestService_TokenAuthStaysUnscoped(t *testing.T) {
	ctx := context.Background()
	repo := newMemAgentTokenRepo()
	tx := &scopeUoW{}
	svc := NewService(tx, repo, &memAuditRepo{}, nil)
	issued, err := NewService(&scopeUoW{}, repo, &memAuditRepo{}, nil).CreatePAT(ctx, uuid.New(), false, CreatePATCommand{Name: "Laptop"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.AuthenticateToken(ctx, issued.RawToken); err != nil {
		t.Fatalf("AuthenticateToken: %v", err)
	}
	svc.RecordClientName(ctx, issued.Token.ID, "Claude Code")
	if len(tx.users) != 0 {
		t.Fatalf("token authentication opened user scopes %v; it is a system path", tx.users)
	}
}
