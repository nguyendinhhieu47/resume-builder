package app

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func newRefreshFixture(t *testing.T) (*Service, *memTokenRepo, *recordingUoW, AuthSession) {
	t.Helper()
	users := newMemUserRepo()
	tokens := &memTokenRepo{tokens: make(map[string]uuid.UUID)}
	uow := &recordingUoW{}
	svc := NewService(Deps{UoW: uow, Users: users, Tokens: tokens, Hasher: stubHasher{}, Issuer: &stubIssuer{}, Usernames: freeNames{}, GuestData: noGuestWork{}})
	session, err := svc.Register(context.Background(), RegisterCommand{
		Name:     "Alex Mercer",
		Email:    "alex@example.com",
		Password: "super-secret-password",
	})
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	return svc, tokens, uow, session
}

func requireCode(t *testing.T, err error, code string) {
	t.Helper()
	if err == nil {
		t.Fatalf("expected error %s, got nil", code)
	}
	appErr, ok := errs.As(err)
	if !ok || appErr.Code != code || appErr.Kind != errs.KindUnauthorized {
		t.Fatalf("expected unauthorized %s, got %v", code, err)
	}
}

func TestRefresh_UnknownOrExpiredTokenIsSessionExpired(t *testing.T) {
	svc, _, _, _ := newRefreshFixture(t)
	_, err := svc.Refresh(context.Background(), "never-issued")
	requireCode(t, err, "SESSION_EXPIRED")
}

func TestRefresh_RotatesWithinFamily(t *testing.T) {
	svc, tokens, _, first := newRefreshFixture(t)
	familyBefore := tokens.families["hash:"+first.RefreshToken]
	if familyBefore == uuid.Nil {
		t.Fatal("register must start a refresh token family")
	}

	second, err := svc.Refresh(context.Background(), first.RefreshToken)
	if err != nil {
		t.Fatalf("refresh: %v", err)
	}
	if second.RefreshToken == first.RefreshToken {
		t.Fatal("refresh must rotate the token")
	}
	if got := tokens.families["hash:"+second.RefreshToken]; got != familyBefore {
		t.Fatalf("rotated token must keep family %s, got %s", familyBefore, got)
	}
	if tokens.revokes != 0 {
		t.Fatalf("first use must not revoke, got %d revokes", tokens.revokes)
	}
}

func TestRefresh_ReuseRevokesAllAndCommits(t *testing.T) {
	svc, tokens, uow, first := newRefreshFixture(t)
	second, err := svc.Refresh(context.Background(), first.RefreshToken)
	if err != nil {
		t.Fatalf("refresh: %v", err)
	}

	// The first token was consumed well outside the grace window.
	tokens.consumed["hash:"+first.RefreshToken] = time.Now().UTC().Add(-time.Minute)
	commitsBefore, rollbacksBefore := uow.commits, uow.rollbacks

	_, err = svc.Refresh(context.Background(), first.RefreshToken)
	requireCode(t, err, "TOKEN_REUSED")
	if tokens.revokes != 1 {
		t.Fatalf("expected family revoke, got %d", tokens.revokes)
	}
	if uow.commits != commitsBefore+1 || uow.rollbacks != rollbacksBefore {
		t.Fatalf("revoke must be committed, not rolled back (commits %d->%d, rollbacks %d->%d)",
			commitsBefore, uow.commits, rollbacksBefore, uow.rollbacks)
	}
	if _, err := svc.Refresh(context.Background(), second.RefreshToken); err == nil {
		t.Fatal("rotated token must be revoked after reuse")
	}
}

func TestRefresh_ConcurrentReuseWithinGrace(t *testing.T) {
	svc, tokens, _, first := newRefreshFixture(t)
	if _, err := svc.Refresh(context.Background(), first.RefreshToken); err != nil {
		t.Fatalf("refresh: %v", err)
	}

	// A second tab presents the same token 3 seconds later.
	tokens.consumed["hash:"+first.RefreshToken] = time.Now().UTC().Add(-3 * time.Second)

	_, err := svc.Refresh(context.Background(), first.RefreshToken)
	requireCode(t, err, "INVALID_TOKEN")
	if tokens.revokes != 0 {
		t.Fatalf("replay within grace must not revoke, got %d revokes", tokens.revokes)
	}
}
