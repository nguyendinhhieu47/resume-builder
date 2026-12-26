package app

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func TestRefresh_TokenOlderThanSessionCutoffIsSessionExpired(t *testing.T) {
	users := newMemUserRepo()
	tokens := &memTokenRepo{tokens: make(map[string]uuid.UUID)}
	svc := NewService(Deps{UoW: &recordingUoW{}, Users: users, Tokens: tokens, Hasher: stubHasher{}, Issuer: &stubIssuer{}, Usernames: freeNames{}, GuestData: noGuestWork{}})
	session, err := svc.Register(context.Background(), RegisterCommand{
		Name: "Alex Mercer", Email: "alex@example.com", Password: "super-secret-password",
	})
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	// The cutoff moved but the token survived: a refresh racing the revocation.
	users.dbNow = time.Now().UTC().Add(time.Second)
	if _, err := users.InvalidateSessions(context.Background(), session.User.ID); err != nil {
		t.Fatalf("invalidate: %v", err)
	}

	got, err := svc.Refresh(context.Background(), session.RefreshToken)
	requireCode(t, err, "SESSION_EXPIRED")
	if got.AccessToken != "" || got.RefreshToken != "" || len(tokens.tokens) != 1 {
		t.Fatalf("nothing must be issued, got %+v with %d tokens", got, len(tokens.tokens))
	}
}

func TestRestartSessions(t *testing.T) {
	for _, tc := range []struct {
		name string
		skew time.Duration // database clock minus app clock
	}{
		{"database clock ahead", time.Minute},
		{"database clock behind", -time.Minute},
	} {
		t.Run(tc.name, func(t *testing.T) {
			ctx := context.Background()
			users := newMemUserRepo()
			tokens := &memTokenRepo{tokens: make(map[string]uuid.UUID)}
			issuer := &stubIssuer{}
			svc := NewService(Deps{UoW: &recordingUoW{}, Users: users, Tokens: tokens, Hasher: stubHasher{}, Issuer: issuer, Usernames: freeNames{}, GuestData: noGuestWork{}})
			old, err := svc.Register(ctx, RegisterCommand{
				Name: "Alex Mercer", Email: "alex@example.com", Password: "super-secret-password",
			})
			if err != nil {
				t.Fatalf("register: %v", err)
			}
			users.dbNow = time.Now().UTC().Add(tc.skew)

			fresh, err := svc.restartSessionsInTx(ctx, old.User, nil)
			if err != nil {
				t.Fatalf("restart: %v", err)
			}
			if issuer.issuedAt.Before(users.dbNow) {
				t.Fatalf("access token issued at %v, before the cutoff %v", issuer.issuedAt, users.dbNow)
			}
			if tc.skew < 0 && issuer.issuedAt.Equal(users.dbNow) {
				t.Fatalf("app clock is later than the cutoff and must be used, got %v", issuer.issuedAt)
			}
			if fresh.User.SessionsValidAfter == nil || !fresh.User.SessionsValidAfter.Equal(users.dbNow) {
				t.Fatalf("session user must carry the cutoff, got %v", fresh.User.SessionsValidAfter)
			}
			if tokens.revokes != 1 || len(tokens.tokens) != 1 {
				t.Fatalf("want one revoke and only the new token, got %d revokes, %d tokens", tokens.revokes, len(tokens.tokens))
			}
			if got := tokens.created["hash:"+fresh.RefreshToken]; !got.Equal(users.dbNow) {
				t.Fatalf("new refresh token created at %v, want the cutoff %v", got, users.dbNow)
			}
			if _, err := svc.Refresh(ctx, old.RefreshToken); err == nil {
				t.Fatal("old refresh token must be revoked")
			}
			if _, err := svc.Refresh(ctx, fresh.RefreshToken); err != nil {
				t.Fatalf("new refresh token must work: %v", err)
			}
		})
	}
}

// Touch is the lock that makes the cutoff read correct, so its failure ends the refresh.
func TestRefresh_TouchFailureIssuesNothing(t *testing.T) {
	users := newMemUserRepo()
	tokens := &memTokenRepo{tokens: make(map[string]uuid.UUID)}
	uow := &recordingUoW{}
	svc := NewService(Deps{UoW: uow, Users: users, Tokens: tokens, Hasher: stubHasher{}, Issuer: &stubIssuer{}, Usernames: freeNames{}, GuestData: noGuestWork{}})
	session, err := svc.Register(context.Background(), RegisterCommand{
		Name: "Alex Mercer", Email: "alex@example.com", Password: "super-secret-password",
	})
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	users.touchErr = errs.Internal("DB_TOUCH_USER", "Failed to update user activity", errors.New("deadlock detected"))

	got, err := svc.Refresh(context.Background(), session.RefreshToken)
	if !errors.Is(err, users.touchErr) {
		t.Fatalf("want the Touch error, got %v", err)
	}
	if got.AccessToken != "" || got.RefreshToken != "" || len(tokens.tokens) != 1 || uow.rollbacks != 1 {
		t.Fatalf("want no session and a rollback, got %+v, %d tokens, %d rollbacks", got, len(tokens.tokens), uow.rollbacks)
	}
}

// A sign-in that overlaps a restart waits for it, so its transaction, and with
// it the token's default creation time, began before the cutoff it then reads.
func TestLogin_TokenIsNotOlderThanTheCutoffItReads(t *testing.T) {
	ctx := context.Background()
	users := newMemUserRepo()
	tokens := &memTokenRepo{tokens: make(map[string]uuid.UUID)}
	svc := NewService(Deps{UoW: &recordingUoW{}, Users: users, Tokens: tokens, Hasher: stubHasher{}, Issuer: &stubIssuer{}, Usernames: freeNames{}, GuestData: noGuestWork{}})
	if _, err := svc.Register(ctx, RegisterCommand{Name: "Alex Mercer", Email: "alex@example.com", Password: "super-secret-password"}); err != nil {
		t.Fatal(err)
	}
	user := users.byEmail["alex@example.com"]
	for name, skew := range map[string]time.Duration{"cutoff later": time.Minute, "cutoff earlier": -time.Minute} {
		users.dbNow = time.Now().UTC().Add(skew)
		cutoff, err := users.InvalidateSessions(ctx, user.ID)
		if err != nil {
			t.Fatal(err)
		}
		before := time.Now().UTC()
		s, err := svc.Login(ctx, LoginCommand{Email: "alex@example.com", Password: "super-secret-password"})
		if err != nil {
			t.Fatal(err)
		}
		created := tokens.created["hash:"+s.RefreshToken]
		if created.Before(cutoff) || created.Before(before) {
			t.Fatalf("%s: created at %v, cutoff %v, signed in at %v", name, created, cutoff, before)
		}
		if _, err := svc.Refresh(ctx, s.RefreshToken); err != nil {
			t.Fatalf("%s: refresh of the new session: %v", name, err)
		}
	}
}
