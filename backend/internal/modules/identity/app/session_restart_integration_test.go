//go:build integration

package app

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/wiring/identitytest"
)

func issuedAt(t *testing.T, accessToken string) time.Time {
	t.Helper()
	var claims jwt.RegisteredClaims
	if _, _, err := jwt.NewParser().ParseUnverified(accessToken, &claims); err != nil || claims.IssuedAt == nil {
		t.Fatalf("read iat: %v", err)
	}
	return claims.IssuedAt.Time
}

func sessionExpired(err error) bool {
	appErr, ok := errs.As(err)
	return ok && appErr.Code == "SESSION_EXPIRED"
}

// A refresh and a session restart for one user run at the same time, at varying
// offsets so both orders happen. Neither may deadlock, the restarted session
// must keep working and whatever the refresh obtained must be refused.
func TestRestartSessions_ConcurrentRefresh(t *testing.T) {
	ctx := context.Background()
	h := identitytest.New(t)
	svc := NewService(Deps{UoW: h.UoW, Users: h.Users, Tokens: h.Tokens, Hasher: h.Hasher, Issuer: h.Issuer, Usernames: h.Usernames, GuestData: noGuestWork{}})

	current, err := svc.Register(ctx, RegisterCommand{
		Name: "Alex Mercer", Email: "alex@example.com", Password: "super-secret-password",
	})
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	before := time.Now()
	dbNow, err := h.DBNow(ctx)
	if err != nil {
		t.Fatalf("database clock: %v", err)
	}
	// How far the app clock, which dates access tokens, runs ahead of the database's.
	skew := max(0, before.Sub(dbNow))

	// At least minRounds, then on until the refresh has both won and lost: a run
	// with only one outcome has not exercised the race.
	const minRounds, maxRounds = 60, 600
	refreshWon, rounds := 0, 0
	for ; rounds < maxRounds && (rounds < minRounds || refreshWon == 0 || refreshWon == rounds); rounds++ {
		round := rounds
		var (
			wg                   sync.WaitGroup
			raced, restarted     AuthSession
			racedErr, restartErr error
		)
		start := make(chan struct{})
		offset := time.Duration(round%20-10) * 500 * time.Microsecond
		wg.Add(2)
		go func() {
			defer wg.Done()
			<-start
			time.Sleep(max(0, offset))
			raced, racedErr = svc.Refresh(ctx, current.RefreshToken)
		}()
		go func() {
			defer wg.Done()
			<-start
			time.Sleep(max(0, -offset))
			restartErr = h.UoW.WithinTransaction(ctx, func(txCtx context.Context) error {
				var txErr error
				restarted, txErr = svc.restartSessionsInTx(txCtx, current.User, nil)
				return txErr
			})
		}()
		close(start)
		wg.Wait()

		if restartErr != nil {
			t.Fatalf("round %d: restart: %v", round, restartErr)
		}
		if racedErr != nil && !sessionExpired(racedErr) {
			t.Fatalf("round %d: refresh: %v", round, racedErr)
		}
		cutoff := *restarted.User.SessionsValidAfter
		if racedErr == nil {
			refreshWon++
			if _, err := svc.Refresh(ctx, raced.RefreshToken); !sessionExpired(err) {
				t.Fatalf("round %d: the raced refresh token must be refused, got %v", round, err)
			}
			// The middleware refuses iat before the cutoff's second; a token of
			// that very second passes, so it is the latest one allowed.
			if iat := issuedAt(t, raced.AccessToken); iat.After(cutoff.Add(skew).Truncate(time.Second)) {
				t.Fatalf("round %d: raced access token iat %v passes the cutoff %v", round, iat, cutoff)
			}
		}
		if iat := issuedAt(t, restarted.AccessToken); iat.Before(cutoff.Truncate(time.Second)) {
			t.Fatalf("round %d: restarted access token iat %v is refused by cutoff %v", round, iat, cutoff)
		}
		// The restarted refresh token works; its successor starts the next round.
		current, err = svc.Refresh(ctx, restarted.RefreshToken)
		if err != nil {
			t.Fatalf("round %d: restarted session: %v", round, err)
		}
	}
	if refreshWon == 0 || refreshWon == rounds {
		t.Fatalf("race not exercised: the refresh won %d of %d rounds", refreshWon, rounds)
	}
	t.Logf("refresh finished first or alongside in %d of %d rounds", refreshWon, rounds)
}

// A token the revocation could not see (stored by a refresh that finished while
// the revocation waited) is refreshed before the restart commits. Refresh must
// wait for the commit and then see the new cutoff, not the one it could read now.
func TestRestartSessions_RefreshOfSurvivingTokenBeforeCommit(t *testing.T) {
	ctx := context.Background()
	h := identitytest.New(t)
	svc := NewService(Deps{UoW: h.UoW, Users: h.Users, Tokens: h.Tokens, Hasher: h.Hasher, Issuer: h.Issuer, Usernames: h.Usernames, GuestData: noGuestWork{}})
	session, err := svc.Register(ctx, RegisterCommand{
		Name: "Alex Mercer", Email: "alex@example.com", Password: "super-secret-password",
	})
	if err != nil {
		t.Fatalf("register: %v", err)
	}
	born, err := h.DBNow(ctx)
	if err != nil {
		t.Fatalf("database clock: %v", err)
	}

	refreshed := make(chan error, 1)
	err = h.UoW.WithinTransaction(ctx, func(txCtx context.Context) error {
		if _, err := svc.restartSessionsInTx(txCtx, session.User, nil); err != nil {
			return err
		}
		// Stored outside the transaction, after its DELETE: the survivor.
		if err := h.Tokens.SaveCreatedAt(ctx, session.User.ID, uuid.New(), h.Issuer.HashRefreshToken("survivor"),
			born.Add(time.Hour), born); err != nil {
			return err
		}
		go func() {
			_, err := svc.Refresh(ctx, "survivor")
			refreshed <- err
		}()
		// Long enough for the refresh to reach the user row. Were it slower, it
		// would see the committed cutoff and be refused all the same.
		time.Sleep(500 * time.Millisecond)
		return nil
	})
	if err != nil {
		t.Fatalf("restart: %v", err)
	}
	if err := <-refreshed; !sessionExpired(err) {
		t.Fatalf("surviving token: want SESSION_EXPIRED, got %v", err)
	}
}
