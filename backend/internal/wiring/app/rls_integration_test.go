//go:build integration

package app

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	agentapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/app"
	agentdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/domain"
	agentinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/infra"
	docapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/app"
	docdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	docinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/infra"
	idinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/infra"
	trackerapp "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/app"
	trackerdomain "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	trackerinfra "github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/infra"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres/pgtest"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// rlsStack is the production wiring of the user-scoped services and the
// repositories behind them, on a fresh migrated database.
type rlsStack struct {
	pool     *pgxpool.Pool
	tx       *postgres.TxManager
	docRepo  *docinfra.PostgresDocumentRepo
	appRepo  *trackerinfra.PostgresApplicationRepo
	tokens   *agentinfra.PostgresTokenRepo
	users    *idinfra.PostgresUserRepo
	docs     *docapp.Service
	tracker  *trackerapp.Service
	agents   *agentapp.Service
	transfer guestTransferAdapter
}

func newRLSStack(t *testing.T) rlsStack {
	t.Helper()
	pool := pgtest.New(t)
	tx := postgres.NewTxManager(pool)
	docRepo := docinfra.NewPostgresDocumentRepo(pool)
	appRepo := trackerinfra.NewPostgresApplicationRepo(pool)
	tokens := agentinfra.NewPostgresTokenRepo(pool)
	owner := docOwnerCheckerAdapter{docs: docRepo}
	return rlsStack{
		pool:     pool,
		tx:       tx,
		docRepo:  docRepo,
		appRepo:  appRepo,
		tokens:   tokens,
		users:    idinfra.NewPostgresUserRepo(pool),
		docs:     docapp.NewService(tx, docRepo, docinfra.NewPostgresVersionRepo(pool), idinfra.NewBcryptHasher(), confirmed{}),
		tracker:  trackerapp.NewService(tx, appRepo, owner),
		agents:   agentapp.NewService(tx, tokens, agentinfra.NewPostgresAuditRepo(pool), owner),
		transfer: guestTransferAdapter{docs: docRepo, apps: appRepo, revokeAgent: tokens.RevokeAllByUser},
	}
}

func (s rlsStack) insertUser(t *testing.T, username string, anonymous bool, lastSeen time.Time) uuid.UUID {
	t.Helper()
	var id uuid.UUID
	var email, password any
	if !anonymous {
		email, password = username+"@example.com", "x"
	}
	if err := s.pool.QueryRow(context.Background(),
		`INSERT INTO users (email, username, password_hash, name, is_anonymous, last_seen_at)
		 VALUES ($1, $2, $3, $2, $4, $5) RETURNING id`,
		email, username, password, anonymous, lastSeen,
	).Scan(&id); err != nil {
		t.Fatalf("insert user %s: %v", username, err)
	}
	return id
}

// must unwraps a (value, error) result: must(f())(t, "what").
func must[T any](v T, err error) func(t *testing.T, what string) T {
	return func(t *testing.T, what string) T {
		t.Helper()
		if err != nil {
			t.Fatalf("%s: %v", what, err)
		}
		return v
	}
}

// TestRLS_UserPathsWorkUnderScope drives every user-facing use case of the
// document, tracker and agentaccess services through the real repositories,
// so each query runs as ezcv_user_scope and must be allowed by the policies.
func TestRLS_UserPathsWorkUnderScope(t *testing.T) {
	ctx := context.Background()
	s := newRLSStack(t)
	now := time.Now().UTC()
	alice := s.insertUser(t, "alice", false, now)
	bob := s.insertUser(t, "bob", false, now)

	// Documents.
	resume := must(s.docs.Create(ctx, docdomain.NewDocumentParams{UserID: alice, Title: "CV", Slug: "cv"}, false))(t, "create resume")
	letter := must(s.docs.Create(ctx, docdomain.NewDocumentParams{
		UserID: alice, DocType: "cover_letter", LinkedResumeID: &resume.ID, Title: "Letter",
	}, true))(t, "create linked cover letter")
	bobDoc := must(s.docs.Create(ctx, docdomain.NewDocumentParams{UserID: bob, Title: "Bob CV", Slug: "cv"}, false))(t, "create bob's document")

	if _, err := s.docs.Get(ctx, alice, bobDoc.ID); !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("alice Get(bob's document) err = %v, want NotFound", err)
	}
	if _, err := s.docs.Create(ctx, docdomain.NewDocumentParams{UserID: alice, LinkedResumeID: &bobDoc.ID}, false); !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("alice linking bob's resume err = %v, want NotFound", err)
	}
	must(s.docs.Get(ctx, alice, resume.ID))(t, "get")
	if list := must(s.docs.List(ctx, alice, false))(t, "list"); len(list) != 2 {
		t.Fatalf("alice List = %d documents, want 2", len(list))
	}
	must(s.docs.ListSummaries(ctx, alice, false))(t, "list summaries")
	must(s.docs.GetActiveResume(ctx, alice))(t, "active resume")

	title := "CV v2"
	snapLabel := "auto"
	_, snapID, err := s.docs.UpdateWithSnapshot(ctx, alice, resume.ID, docapp.UpdateCommand{Title: &title, AutoSnapshotLabel: &snapLabel})
	if err != nil || snapID == nil {
		t.Fatalf("UpdateWithSnapshot = snapshot %v, err %v", snapID, err)
	}
	label := "manual"
	ver := must(s.docs.CreateVersion(ctx, alice, resume.ID, &label))(t, "create version")
	if vers := must(s.docs.ListVersions(ctx, alice, resume.ID))(t, "list versions"); len(vers) != 2 {
		t.Fatalf("ListVersions = %d, want 2", len(vers))
	}
	if _, err := s.docs.ListVersions(ctx, alice, bobDoc.ID); !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("alice ListVersions(bob's document) err = %v, want NotFound", err)
	}
	if _, _, err := s.docs.RestoreVersion(ctx, alice, resume.ID, ver.ID, &snapLabel); err != nil {
		t.Fatalf("RestoreVersion: %v", err)
	}
	dup := must(s.docs.Duplicate(ctx, alice, resume.ID, true))(t, "duplicate")
	if err := s.docs.SoftDelete(ctx, alice, dup.ID); err != nil {
		t.Fatalf("SoftDelete: %v", err)
	}
	must(s.docs.Restore(ctx, alice, dup.ID, true))(t, "restore")

	// Tracker.
	app := must(s.tracker.Create(ctx, trackerdomain.NewApplicationParams{
		UserID: alice, ResumeID: &resume.ID, CoverLetterID: &letter.ID, Company: "Acme", Position: "Dev",
	}, true))(t, "create application")
	if _, err := s.tracker.Create(ctx, trackerdomain.NewApplicationParams{
		UserID: alice, ResumeID: &bobDoc.ID, Company: "Acme", Position: "Dev",
	}, false); !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("alice application on bob's resume err = %v, want NotFound", err)
	}
	company := "Globex"
	must(s.tracker.Update(ctx, alice, app.ID, trackerdomain.ApplicationPatch{Company: &company}))(t, "update application")
	if apps := must(s.tracker.List(ctx, alice))(t, "list applications"); len(apps) != 1 {
		t.Fatalf("tracker List = %d, want 1", len(apps))
	}
	if err := s.tracker.Delete(ctx, alice, app.ID); err != nil {
		t.Fatalf("delete application: %v", err)
	}

	// Agent access.
	pair := must(s.agents.CreatePairing(ctx, alice, true, agentapp.CreatePairingCommand{Name: "Claude", DocumentID: &resume.ID}))(t, "create pairing")
	if _, err := s.agents.CreatePairing(ctx, alice, false, agentapp.CreatePairingCommand{Name: "x", DocumentID: &bobDoc.ID}); !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("alice pairing on bob's document err = %v, want NotFound", err)
	}
	if pairs := must(s.agents.ListPairings(ctx, alice))(t, "list pairings"); len(pairs) != 1 {
		t.Fatalf("ListPairings = %d, want 1", len(pairs))
	}
	pat := must(s.agents.CreatePAT(ctx, alice, false, agentapp.CreatePATCommand{Name: "Laptop"}))(t, "create PAT")
	if pats := must(s.agents.ListPATs(ctx, alice))(t, "list PATs"); len(pats) != 1 {
		t.Fatalf("ListPATs = %d, want 1", len(pats))
	}
	s.agents.RecordAudit(ctx, agentdomain.AuditLog{UserID: alice, TokenID: &pair.Token.ID, ToolName: "get_document", TargetID: &resume.ID})
	if logs := must(s.agents.ListAuditLogs(ctx, alice, 10))(t, "list audit logs"); len(logs) != 1 {
		t.Fatalf("ListAuditLogs = %d, want 1", len(logs))
	}
	if logs := must(s.agents.ListAuditLogsSince(ctx, alice, now.Add(-time.Hour), 10))(t, "list audit logs since"); len(logs) != 1 {
		t.Fatalf("ListAuditLogsSince = %d, want 1", len(logs))
	}
	if err := s.agents.RevokeToken(ctx, alice, pat.Token.ID); err != nil {
		t.Fatalf("RevokeToken: %v", err)
	}
	if err := s.agents.RevokeToken(ctx, bob, pair.Token.ID); err == nil {
		t.Fatal("bob revoked alice's pairing, want an error")
	}
}

// TestRLS_SystemPathsThroughRepos: the paths that work across users keep
// running unscoped and are not affected by the policies.
func TestRLS_SystemPathsThroughRepos(t *testing.T) {
	ctx := context.Background()
	s := newRLSStack(t)
	now := time.Now().UTC()
	alice := s.insertUser(t, "alice", false, now)

	t.Run("public share lookup", func(t *testing.T) {
		doc := must(s.docs.Create(ctx, docdomain.NewDocumentParams{UserID: alice, Title: "Public", Slug: "public"}, false))(t, "create")
		public := true
		must(s.docs.Update(ctx, alice, doc.ID, docapp.UpdateCommand{IsPublic: &public}))(t, "publish")
		must(s.docs.GetPublic(ctx, "alice", "public", ""))(t, "first public read")
		got := must(s.docs.GetPublic(ctx, "alice", "public", ""))(t, "second public read")
		if got.ID != doc.ID || got.ViewCount != 2 {
			t.Fatalf("GetPublic = doc %s with %d views, want %s with 2", got.ID, got.ViewCount, doc.ID)
		}
	})

	t.Run("guest merge transfers ownership", func(t *testing.T) {
		guest := s.insertUser(t, "guest", true, now)
		doc := must(s.docs.Create(ctx, docdomain.NewDocumentParams{UserID: guest, Title: "Guest CV", Slug: "guest-cv"}, true))(t, "guest document")
		must(s.tracker.Create(ctx, trackerdomain.NewApplicationParams{UserID: guest, ResumeID: &doc.ID, Company: "A", Position: "B"}, true))(t, "guest application")
		pair := must(s.agents.CreatePairing(ctx, guest, true, agentapp.CreatePairingCommand{Name: "Claude"}))(t, "guest pairing")

		if err := s.tx.WithinTransaction(ctx, func(txCtx context.Context) error {
			return s.transfer.TransferOwnership(txCtx, guest, alice)
		}); err != nil {
			t.Fatalf("TransferOwnership: %v", err)
		}
		if _, err := s.docs.Get(ctx, alice, doc.ID); err != nil {
			t.Fatalf("alice Get(merged document): %v", err)
		}
		if apps := must(s.tracker.List(ctx, alice))(t, "alice applications"); len(apps) != 1 {
			t.Fatalf("alice applications after merge = %d, want 1", len(apps))
		}
		if _, err := s.agents.AuthenticateToken(ctx, pair.RawToken); err == nil {
			t.Fatal("guest pairing still authenticates after merge, want revoked")
		}
	})

	t.Run("inactive guest cleanup", func(t *testing.T) {
		stale := s.insertUser(t, "stale", true, now.Add(-100*24*time.Hour))
		must(s.docs.Create(ctx, docdomain.NewDocumentParams{UserID: stale, Title: "Old"}, true))(t, "stale document")
		deleted, err := s.users.DeleteAnonymousInactive(ctx, now.Add(-90*24*time.Hour))
		if err != nil || deleted != 1 {
			t.Fatalf("DeleteAnonymousInactive = %d, %v; want 1, nil", deleted, err)
		}
	})

	t.Run("agent token lookup", func(t *testing.T) {
		pat := must(s.agents.CreatePAT(ctx, alice, false, agentapp.CreatePATCommand{Name: "CLI"}))(t, "create PAT")
		p, err := s.agents.AuthenticateToken(ctx, pat.RawToken)
		if err != nil || p.UserID != alice {
			t.Fatalf("AuthenticateToken = user %s, %v; want %s", p.UserID, err, alice)
		}
	})
}

// confirmed stands for users who have confirmed their address.
type confirmed struct{}

func (confirmed) EmailConfirmationRequired(context.Context, uuid.UUID) (bool, error) {
	return false, nil
}
