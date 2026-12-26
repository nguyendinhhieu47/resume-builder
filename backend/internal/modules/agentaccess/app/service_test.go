package app

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

type memAgentTokenRepo struct {
	tokens  map[uuid.UUID]domain.AgentToken
	isAnon  map[uuid.UUID]bool
	touched []uuid.UUID
}

func newMemAgentTokenRepo() *memAgentTokenRepo {
	return &memAgentTokenRepo{
		tokens: make(map[uuid.UUID]domain.AgentToken),
		isAnon: make(map[uuid.UUID]bool),
	}
}

func (r *memAgentTokenRepo) Create(_ context.Context, tok domain.AgentToken) (domain.AgentToken, error) {
	tok.ID = uuid.New()
	tok.CreatedAt = time.Now().UTC()
	r.tokens[tok.ID] = tok
	return tok, nil
}

func (r *memAgentTokenRepo) CountActiveByKind(_ context.Context, userID uuid.UUID, kind domain.TokenKind) (int, error) {
	now := time.Now().UTC()
	c := 0
	for _, t := range r.tokens {
		if t.UserID == userID && t.Kind == kind && t.IsActive(now) {
			c++
		}
	}
	return c, nil
}

func (r *memAgentTokenRepo) ListByUserAndKind(_ context.Context, userID uuid.UUID, kind domain.TokenKind) ([]domain.AgentToken, error) {
	var out []domain.AgentToken
	for _, t := range r.tokens {
		if t.UserID == userID && t.Kind == kind && t.RevokedAt == nil {
			out = append(out, t)
		}
	}
	return out, nil
}

func (r *memAgentTokenRepo) GetByHashWithOwner(_ context.Context, tokenHash string) (domain.AgentToken, domain.TokenOwnerInfo, error) {
	for _, t := range r.tokens {
		if t.TokenHash == tokenHash {
			anon := r.isAnon[t.UserID]
			role := "user"
			if anon {
				role = "guest"
			}
			return t, domain.TokenOwnerInfo{Role: role, IsAnonymous: anon}, nil
		}
	}
	return domain.AgentToken{}, domain.TokenOwnerInfo{}, errs.NotFound("TOKEN_NOT_FOUND", "not found")
}

func (r *memAgentTokenRepo) TouchUsage(_ context.Context, tokenID uuid.UUID, lastUsedAt time.Time, nextExpiresAt *time.Time) error {
	r.touched = append(r.touched, tokenID)
	t := r.tokens[tokenID]
	t.LastUsedAt = &lastUsedAt
	if nextExpiresAt != nil {
		t.ExpiresAt = nextExpiresAt
	}
	r.tokens[tokenID] = t
	return nil
}

func (r *memAgentTokenRepo) SetClientNameIfEmpty(_ context.Context, tokenID uuid.UUID, clientName string) error {
	t := r.tokens[tokenID]
	if t.ClientName == nil || *t.ClientName == "" {
		t.ClientName = &clientName
		r.tokens[tokenID] = t
	}
	return nil
}

func (r *memAgentTokenRepo) Revoke(_ context.Context, userID, tokenID uuid.UUID) error {
	t, ok := r.tokens[tokenID]
	if !ok || t.UserID != userID || t.RevokedAt != nil {
		return errs.NotFound("TOKEN_NOT_FOUND", "not found")
	}
	now := time.Now().UTC()
	t.RevokedAt = &now
	r.tokens[tokenID] = t
	return nil
}

func (r *memAgentTokenRepo) RevokeAllByUser(_ context.Context, userID uuid.UUID) error {
	now := time.Now().UTC()
	for id, t := range r.tokens {
		if t.UserID == userID {
			t.RevokedAt = &now
			r.tokens[id] = t
		}
	}
	return nil
}

type memAuditRepo struct {
	logs []domain.AuditLog
}

func (r *memAuditRepo) Create(_ context.Context, l domain.AuditLog) (domain.AuditLog, error) {
	l.ID = uuid.New()
	r.logs = append(r.logs, l)
	return l, nil
}
func (r *memAuditRepo) ListByUser(_ context.Context, userID uuid.UUID, _ int) ([]domain.AuditLog, error) {
	return r.logs, nil
}
func (r *memAuditRepo) ListByUserSince(_ context.Context, userID uuid.UUID, since time.Time, limit int) ([]domain.AuditLog, error) {
	out := []domain.AuditLog{}
	for _, l := range r.logs {
		if l.UserID == userID && l.CreatedAt.After(since) && len(out) < limit {
			out = append(out, l)
		}
	}
	return out, nil
}

func TestPairingGuestLimitsAndAuth(t *testing.T) {
	repo := newMemAgentTokenRepo()
	audits := &memAuditRepo{}
	svc := NewService(uow.Noop{}, repo, audits, ownsAll{})

	guestID := uuid.New()
	repo.isAnon[guestID] = true
	docID := uuid.New()

	// Guest cannot create PATs.
	if _, err := svc.CreatePAT(context.Background(), guestID, true, CreatePATCommand{Name: "Laptop"}); !errs.IsKind(err, errs.KindForbidden) {
		t.Fatalf("expected KindForbidden for guest PAT, got %v", err)
	}

	// Guest can create up to 2 active pairings.
	p1, err := svc.CreatePairing(context.Background(), guestID, true, CreatePairingCommand{Name: "Claude Code", DocumentID: &docID})
	if err != nil {
		t.Fatalf("create pairing 1 failed: %v", err)
	}
	p2, err := svc.CreatePairing(context.Background(), guestID, true, CreatePairingCommand{Name: "Cursor"})
	if err != nil {
		t.Fatalf("create pairing 2 failed: %v", err)
	}
	if _, err := svc.CreatePairing(context.Background(), guestID, true, CreatePairingCommand{Name: "3rd"}); !errs.IsKind(err, errs.KindForbidden) {
		t.Fatalf("expected KindForbidden on 3rd guest pairing, got %v", err)
	}

	// Authenticate p1 and check scoped document & anonymous principal.
	principal, err := svc.AuthenticateToken(context.Background(), p1.RawToken)
	if err != nil {
		t.Fatalf("authenticate pairing failed: %v", err)
	}
	if !principal.IsAnonymous || principal.UserID != guestID || principal.DocumentID == nil || *principal.DocumentID != docID {
		t.Fatalf("unexpected principal: %+v", principal)
	}

	// Revoke p2 and confirm it fails auth and frees a slot.
	if err := svc.RevokeToken(context.Background(), guestID, p2.Token.ID); err != nil {
		t.Fatalf("revoke failed: %v", err)
	}
	if _, err := svc.AuthenticateToken(context.Background(), p2.RawToken); err == nil {
		t.Fatal("expected revoked token to fail authentication")
	}
	if _, err := svc.CreatePairing(context.Background(), guestID, true, CreatePairingCommand{Name: "Replacement"}); err != nil {
		t.Fatalf("expected 2nd pairing slot after revoke, got %v", err)
	}
}

func TestAuthenticateToken_ThrottlesTouch(t *testing.T) {
	repo := newMemAgentTokenRepo()
	svc := NewService(uow.Noop{}, repo, &memAuditRepo{}, ownsAll{})
	now := time.Now().UTC()
	svc.nowFn = func() time.Time { return now }

	issued, err := svc.CreatePAT(context.Background(), uuid.New(), false, CreatePATCommand{Name: "Laptop"})
	if err != nil {
		t.Fatalf("create PAT: %v", err)
	}
	authenticate := func() {
		t.Helper()
		if _, err := svc.AuthenticateToken(context.Background(), issued.RawToken); err != nil {
			t.Fatalf("authenticate: %v", err)
		}
	}

	authenticate() // never used before: touches
	now = now.Add(10 * time.Second)
	authenticate() // within a minute: skipped
	if len(repo.touched) != 1 {
		t.Fatalf("expected 1 touch within the minute, got %d", len(repo.touched))
	}
	now = now.Add(time.Minute)
	authenticate()
	if len(repo.touched) != 2 {
		t.Fatalf("expected touch after a minute, got %d", len(repo.touched))
	}
}

// failingTokens answers as a repository does while the database is down.
type failingTokens struct{ *memAgentTokenRepo }

func (failingTokens) GetByHashWithOwner(context.Context, string) (domain.AgentToken, domain.TokenOwnerInfo, error) {
	return domain.AgentToken{}, domain.TokenOwnerInfo{}, errs.Internal("DB_GET_TOKEN", "down", nil)
}

func TestAuthenticateToken_TellsAnOutageFromABadToken(t *testing.T) {
	repo := newMemAgentTokenRepo()
	if _, err := NewService(uow.Noop{}, repo, nil, nil).AuthenticateToken(t.Context(), "ezcv_pat_unknown"); !errs.IsKind(err, errs.KindUnauthorized) {
		t.Errorf("unknown token: %v, want unauthorized", err)
	}
	if _, err := NewService(uow.Noop{}, failingTokens{repo}, nil, nil).AuthenticateToken(t.Context(), "ezcv_pat_any"); !errs.IsKind(err, errs.KindInternal) {
		t.Errorf("database down: %v, want internal", err)
	}
}
