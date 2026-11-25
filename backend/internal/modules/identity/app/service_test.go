package app

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// recordingUoW simulates transactional commit vs rollback behavior in unit tests.
type recordingUoW struct {
	commits   int
	rollbacks int
	onRollback func()
}

func (u *recordingUoW) WithinTransaction(ctx context.Context, fn func(ctx context.Context) error) error {
	if err := fn(ctx); err != nil {
		u.rollbacks++
		if u.onRollback != nil {
			u.onRollback()
		}
		return err
	}
	u.commits++
	return nil
}

type memUserRepo struct {
	byEmail map[string]domain.User
	byID    map[uuid.UUID]domain.User
}

func newMemUserRepo() *memUserRepo {
	return &memUserRepo{
		byEmail: make(map[string]domain.User),
		byID:    make(map[uuid.UUID]domain.User),
	}
}

func (r *memUserRepo) Create(_ context.Context, u domain.User) (domain.User, error) {
	if _, exists := r.byEmail[u.Email]; exists {
		return domain.User{}, errs.Conflict("EMAIL_TAKEN", "Email already registered")
	}
	u.ID = uuid.New()
	r.byEmail[u.Email] = u
	r.byID[u.ID] = u
	return u, nil
}

func (r *memUserRepo) GetByEmail(_ context.Context, email string) (domain.User, error) {
	u, ok := r.byEmail[email]
	if !ok {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "not found")
	}
	return u, nil
}

func (r *memUserRepo) GetByID(_ context.Context, id uuid.UUID) (domain.User, error) {
	u, ok := r.byID[id]
	if !ok {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "not found")
	}
	return u, nil
}

type memTokenRepo struct {
	tokens   map[string]uuid.UUID
	failSave bool
}

func (r *memTokenRepo) Save(_ context.Context, uid uuid.UUID, hash string, _ time.Time) error {
	if r.failSave {
		return errs.Internal("DB_DOWN", "simulated token save failure", errors.New("connection reset"))
	}
	r.tokens[hash] = uid
	return nil
}

func (r *memTokenRepo) Consume(_ context.Context, hash string) (uuid.UUID, error) {
	uid, ok := r.tokens[hash]
	if !ok {
		return uuid.Nil, errs.NotFound("INVALID_TOKEN", "not found")
	}
	delete(r.tokens, hash)
	return uid, nil
}

type stubHasher struct{}

func (stubHasher) Hash(raw string) (string, error)   { return "hashed:" + raw, nil }
func (stubHasher) Compare(hashed, raw string) bool   { return hashed == "hashed:"+raw }

type stubIssuer struct{ seq int }

func (i *stubIssuer) IssueAccessToken(uid uuid.UUID, _ time.Time) (string, error) {
	return "jwt:" + uid.String(), nil
}
func (i *stubIssuer) GenerateRefreshToken() (string, string, error) {
	i.seq++
	raw := "rt-" + string(rune('a'+i.seq))
	return raw, "hash:" + raw, nil
}
func (i *stubIssuer) HashRefreshToken(raw string) string { return "hash:" + raw }

func TestRegisterAndRefreshAtomicRollback(t *testing.T) {
	users := newMemUserRepo()
	tokens := &memTokenRepo{tokens: make(map[string]uuid.UUID)}
	uow := &recordingUoW{}
	svc := NewService(uow, users, tokens, stubHasher{}, &stubIssuer{})

	session, err := svc.Register(context.Background(), RegisterCommand{
		Name:     "Alex Mercer",
		Email:    "ALEX@example.com",
		Password: "super-secret-password",
	})
	if err != nil {
		t.Fatalf("unexpected register error: %v", err)
	}
	if uow.commits != 1 {
		t.Fatalf("expected 1 committed UoW transaction, got %d", uow.commits)
	}
	if session.User.Email != "alex@example.com" {
		t.Fatalf("expected normalized email, got %s", session.User.Email)
	}

	// Simulate failure when saving rotated refresh token: UnitOfWork must roll back so consumed token is restored.
	snapshotTokens := make(map[string]uuid.UUID, len(tokens.tokens))
	for k, v := range tokens.tokens {
		snapshotTokens[k] = v
	}
	uow.onRollback = func() {
		tokens.tokens = snapshotTokens
	}
	tokens.failSave = true

	if _, err := svc.Refresh(context.Background(), session.RefreshToken); err == nil {
		t.Fatal("expected refresh to fail when Save fails inside UoW")
	}
	if uow.rollbacks != 1 {
		t.Fatalf("expected 1 UoW rollback, got %d", uow.rollbacks)
	}
	if len(tokens.tokens) != 1 {
		t.Fatalf("expected original refresh token to remain intact after rollback, got %d tokens", len(tokens.tokens))
	}
}
