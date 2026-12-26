package app

import (
	"context"
	"errors"
	"strconv"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

// recordingUoW simulates transactional commit vs rollback behavior in unit tests.
type recordingUoW struct {
	commits    int
	rollbacks  int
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

// WithinUserTransaction fails: identity is a system path and must stay unscoped.
func (u *recordingUoW) WithinUserTransaction(context.Context, uuid.UUID, func(ctx context.Context) error) error {
	return errors.New("identity use cases must not open a user-scoped transaction")
}

type memUserRepo struct {
	byEmail  map[string]domain.User
	byID     map[uuid.UUID]domain.User
	dbNow    time.Time
	touchErr error
}

func newMemUserRepo() *memUserRepo {
	return &memUserRepo{
		byEmail: make(map[string]domain.User),
		byID:    make(map[uuid.UUID]domain.User),
	}
}

func (r *memUserRepo) Create(_ context.Context, u domain.User) (domain.User, error) {
	if u.Email != "" {
		if _, exists := r.byEmail[u.Email]; exists {
			return domain.User{}, errs.Conflict("EMAIL_TAKEN", "Email already registered")
		}
	}
	u.ID = uuid.New()
	if u.Email != "" {
		r.byEmail[u.Email] = u
	}
	r.byID[u.ID] = u
	return u, nil
}

func (r *memUserRepo) GetByEmail(_ context.Context, email string) (domain.User, error) {
	u, ok := r.byEmail[email]
	if !ok || u.IsAnonymous {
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

func (r *memUserRepo) GetByIDForUpdate(ctx context.Context, id uuid.UUID) (domain.User, error) {
	return r.GetByID(ctx, id)
}

func (r *memUserRepo) Upgrade(_ context.Context, u domain.User) (domain.User, error) {
	if existing, exists := r.byEmail[u.Email]; exists && existing.ID != u.ID {
		return domain.User{}, errs.Conflict("EMAIL_TAKEN", "Email already registered")
	}
	r.byEmail[u.Email] = u
	r.byID[u.ID] = u
	return u, nil
}

func (r *memUserRepo) DeleteByID(_ context.Context, id uuid.UUID) error {
	if u, ok := r.byID[id]; ok {
		delete(r.byEmail, u.Email)
		delete(r.byID, id)
	}
	return nil
}

func (r *memUserRepo) Touch(_ context.Context, _ uuid.UUID) error { return r.touchErr }

// InvalidateSessions stands in for the database clock with dbNow (time.Now when zero).
func (r *memUserRepo) InvalidateSessions(_ context.Context, id uuid.UUID) (time.Time, error) {
	u, ok := r.byID[id]
	if !ok {
		return time.Time{}, errs.NotFound("USER_NOT_FOUND", "not found")
	}
	cutoff := r.dbNow
	if cutoff.IsZero() {
		cutoff = time.Now().UTC()
	}
	u.SessionsValidAfter = &cutoff
	r.byID[id] = u
	if u.Email != "" {
		r.byEmail[u.Email] = u
	}
	return cutoff, nil
}

func (r *memUserRepo) MarkEmailVerified(_ context.Context, id uuid.UUID, email string, at time.Time) (bool, error) {
	u, ok := r.byID[id]
	if !ok || u.Email != email || u.EmailVerifiedAt != nil {
		return false, nil
	}
	u.EmailVerifiedAt = &at
	r.byID[id], r.byEmail[u.Email] = u, u
	return true, nil
}

func (r *memUserRepo) ResetPassword(_ context.Context, id uuid.UUID, email, hash string, at time.Time) (bool, error) {
	u, ok := r.byID[id]
	if !ok || u.Email != email {
		return false, nil
	}
	u.PasswordHash = hash
	if u.EmailVerifiedAt == nil {
		u.EmailVerifiedAt = &at
	}
	r.byID[id], r.byEmail[u.Email] = u, u
	return true, nil
}

func (r *memUserRepo) UpdateProfile(_ context.Context, id uuid.UUID, name, username string) (domain.User, error) {
	u, ok := r.byID[id]
	if !ok {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "not found")
	}
	u.Name, u.Username = name, username
	r.byID[id], r.byEmail[u.Email] = u, u
	return u, nil
}

func (r *memUserRepo) ChangeEmail(_ context.Context, id uuid.UUID, email string, at time.Time) error {
	u, ok := r.byID[id]
	if !ok {
		return errs.NotFound("USER_NOT_FOUND", "not found")
	}
	if other, exists := r.byEmail[email]; exists && other.ID != id {
		return errs.Conflict("EMAIL_TAKEN", "Email already registered")
	}
	delete(r.byEmail, u.Email)
	u.Email, u.EmailVerifiedAt = email, &at
	r.byID[id], r.byEmail[email] = u, u
	return nil
}

func (r *memUserRepo) ChangePassword(_ context.Context, id uuid.UUID, hash string) error {
	u, ok := r.byID[id]
	if !ok {
		return errs.NotFound("USER_NOT_FOUND", "not found")
	}
	u.PasswordHash = hash
	r.byID[id], r.byEmail[u.Email] = u, u
	return nil
}

func (r *memUserRepo) DeleteAnonymousInactive(_ context.Context, before time.Time) (int64, error) {
	var count int64
	for id, u := range r.byID {
		if u.IsAnonymous && u.LastSeenAt.Before(before) {
			delete(r.byID, id)
			count++
		}
	}
	return count, nil
}

type memTokenRepo struct {
	tokens   map[string]uuid.UUID
	families map[string]uuid.UUID
	consumed map[string]time.Time
	created  map[string]time.Time
	revokes  int
	failSave bool
}

func (r *memTokenRepo) Save(_ context.Context, uid, familyID uuid.UUID, hash string, _ time.Time) error {
	if r.failSave {
		return errs.Internal("DB_DOWN", "simulated token save failure", errors.New("connection reset"))
	}
	if r.families == nil {
		r.families = make(map[string]uuid.UUID)
	}
	if r.created == nil {
		r.created = make(map[string]time.Time)
	}
	r.tokens[hash] = uid
	r.families[hash] = familyID
	r.created[hash] = time.Now().UTC()
	return nil
}

func (r *memTokenRepo) SaveCreatedAt(ctx context.Context, uid, familyID uuid.UUID, hash string, expiresAt, createdAt time.Time) error {
	if err := r.Save(ctx, uid, familyID, hash, expiresAt); err != nil {
		return err
	}
	r.created[hash] = createdAt
	return nil
}

func (r *memTokenRepo) Consume(_ context.Context, hash string, now time.Time) (domain.ConsumedRefreshToken, error) {
	uid, ok := r.tokens[hash]
	if !ok {
		return domain.ConsumedRefreshToken{}, errs.NotFound("INVALID_TOKEN", "not found")
	}
	if r.consumed == nil {
		r.consumed = make(map[string]time.Time)
	}
	out := domain.ConsumedRefreshToken{UserID: uid, FamilyID: r.families[hash], CreatedAt: r.created[hash]}
	if prior, seen := r.consumed[hash]; seen {
		out.PreviouslyConsumedAt = &prior
	} else {
		r.consumed[hash] = now
	}
	return out, nil
}

func (r *memTokenRepo) RevokeAllByUser(_ context.Context, userID uuid.UUID) error {
	r.revokes++
	for h, uid := range r.tokens {
		if uid == userID {
			delete(r.tokens, h)
			delete(r.families, h)
			delete(r.consumed, h)
		}
	}
	return nil
}

func (r *memTokenRepo) RevokeAllByToken(ctx context.Context, hash string) (bool, error) {
	uid, ok := r.tokens[hash]
	if !ok {
		return false, nil
	}
	return true, r.RevokeAllByUser(ctx, uid)
}

func (r *memTokenRepo) DeleteExpired(_ context.Context, _ time.Time) (int64, error) { return 0, nil }

type stubTransfer struct {
	transfers [][2]uuid.UUID
}

func (s *stubTransfer) Summarize(_ context.Context, _ uuid.UUID) (domain.GuestDataSummary, error) {
	return domain.GuestDataSummary{DocumentsCount: 2, ApplicationsCount: 1}, nil
}

func (s *stubTransfer) TransferOwnership(_ context.Context, from, to uuid.UUID) error {
	s.transfers = append(s.transfers, [2]uuid.UUID{from, to})
	return nil
}

type stubHasher struct{}

func (stubHasher) Hash(raw string) (string, error) { return "hashed:" + raw, nil }
func (stubHasher) Compare(hashed, raw string) bool { return hashed == "hashed:"+raw }

type stubIssuer struct {
	seq      int
	issuedAt time.Time // the last access token's issue time
}

func (i *stubIssuer) IssueAccessToken(uid uuid.UUID, role string, isAnon bool, now time.Time) (string, error) {
	i.issuedAt = now
	flag := "user"
	if isAnon {
		flag = "anon"
	}
	return "jwt:" + uid.String() + ":" + role + ":" + flag, nil
}
func (i *stubIssuer) GenerateRefreshToken() (string, string, error) {
	i.seq++
	raw := "rt-" + strconv.Itoa(i.seq)
	return raw, "hash:" + raw, nil
}
func (i *stubIssuer) HashRefreshToken(raw string) string { return "hash:" + raw }

func TestRegisterAndRefreshAtomicRollback(t *testing.T) {
	users := newMemUserRepo()
	tokens := &memTokenRepo{tokens: make(map[string]uuid.UUID)}
	uow := &recordingUoW{}
	svc := NewService(Deps{UoW: uow, Users: users, Tokens: tokens, Hasher: stubHasher{}, Issuer: &stubIssuer{}, Usernames: freeNames{}, GuestData: noGuestWork{}})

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

func TestGuestStartAndInPlaceUpgrade(t *testing.T) {
	users := newMemUserRepo()
	tokens := &memTokenRepo{tokens: make(map[string]uuid.UUID)}
	uow := &recordingUoW{}
	svc := NewService(Deps{UoW: uow, Users: users, Tokens: tokens, Hasher: stubHasher{}, Issuer: &stubIssuer{}, Usernames: freeNames{}, GuestData: noGuestWork{}})

	guestSess, err := svc.StartGuest(context.Background())
	if err != nil {
		t.Fatalf("start guest failed: %v", err)
	}
	if !guestSess.User.IsAnonymous || guestSess.User.Role != "guest" {
		t.Fatalf("expected anonymous guest user, got %+v", guestSess.User)
	}

	upgradedSess, err := svc.Register(context.Background(), RegisterCommand{
		Name:          "Jane Doe",
		Email:         "jane@example.com",
		Password:      "password-123",
		CurrentUserID: &guestSess.User.ID,
	})
	if err != nil {
		t.Fatalf("upgrade failed: %v", err)
	}
	if upgradedSess.User.ID != guestSess.User.ID {
		t.Fatalf("expected upgrade to preserve guest user_id %s, got %s", guestSess.User.ID, upgradedSess.User.ID)
	}
	if upgradedSess.User.IsAnonymous || upgradedSess.User.Role != "user" {
		t.Fatalf("expected upgraded registered user, got %+v", upgradedSess.User)
	}
	// Old guest refresh token must have been revoked and replaced by the new one.
	if _, err := svc.Refresh(context.Background(), guestSess.RefreshToken); err == nil {
		t.Fatal("expected old guest refresh token to be revoked after upgrade")
	}
}

func TestLoginMergeAndDiscardGuest(t *testing.T) {
	users := newMemUserRepo()
	tokens := &memTokenRepo{tokens: make(map[string]uuid.UUID)}
	uow := &recordingUoW{}
	transfer := &stubTransfer{}
	svc := NewService(Deps{UoW: uow, Users: users, Tokens: tokens, Hasher: stubHasher{}, Issuer: &stubIssuer{}, Usernames: freeNames{}, GuestData: transfer})

	realSess, err := svc.Register(context.Background(), RegisterCommand{
		Name:     "Real User",
		Email:    "real@example.com",
		Password: "password-123",
	})
	if err != nil {
		t.Fatalf("register real user failed: %v", err)
	}

	guest1, _ := svc.StartGuest(context.Background())
	loggedIn, err := svc.Login(context.Background(), LoginCommand{
		Email:         "real@example.com",
		Password:      "password-123",
		CurrentUserID: &guest1.User.ID,
		MergeGuest:    true,
	})
	if err != nil {
		t.Fatalf("login with merge failed: %v", err)
	}
	if loggedIn.User.ID != realSess.User.ID {
		t.Fatalf("expected real user ID, got %s", loggedIn.User.ID)
	}
	if len(transfer.transfers) != 1 || transfer.transfers[0] != [2]uuid.UUID{guest1.User.ID, realSess.User.ID} {
		t.Fatalf("expected guest data transfer from %s to %s, got %+v", guest1.User.ID, realSess.User.ID, transfer.transfers)
	}
	if _, err := users.GetByID(context.Background(), guest1.User.ID); err == nil {
		t.Fatal("expected guest user to be deleted after merge")
	}

	guest2, _ := svc.StartGuest(context.Background())
	if _, err := svc.Login(context.Background(), LoginCommand{
		Email:         "real@example.com",
		Password:      "password-123",
		CurrentUserID: &guest2.User.ID,
		MergeGuest:    false,
	}); err != nil {
		t.Fatalf("login with discard failed: %v", err)
	}
	if len(transfer.transfers) != 1 {
		t.Fatalf("expected no transfer when MergeGuest=false, got %d", len(transfer.transfers))
	}
	if _, err := users.GetByID(context.Background(), guest2.User.ID); err == nil {
		t.Fatal("expected guest2 user to be deleted after discard")
	}
}

func TestLogoutRevokesRefreshTokens(t *testing.T) {
	users := newMemUserRepo()
	tokens := &memTokenRepo{tokens: make(map[string]uuid.UUID)}
	uow := &recordingUoW{}
	svc := NewService(Deps{UoW: uow, Users: users, Tokens: tokens, Hasher: stubHasher{}, Issuer: &stubIssuer{}, Usernames: freeNames{}, GuestData: noGuestWork{}})

	sess, err := svc.Register(context.Background(), RegisterCommand{
		Name:     "Logout User",
		Email:    "logout@example.com",
		Password: "password-123",
	})
	if err != nil {
		t.Fatalf("register failed: %v", err)
	}

	if err := svc.Logout(context.Background(), sess.User.ID); err != nil {
		t.Fatalf("logout failed: %v", err)
	}

	if _, err := svc.Refresh(context.Background(), sess.RefreshToken); err == nil {
		t.Fatal("expected refresh token to be revoked after logout")
	} else if !errs.IsKind(err, errs.KindUnauthorized) && !errs.IsKind(err, errs.KindNotFound) {
		t.Fatalf("expected unauthorized or not found error, got %v", err)
	}
}

type countingHasher struct {
	compares int
}

func (h *countingHasher) Hash(raw string) (string, error) { return "pw:" + raw, nil }
func (h *countingHasher) Compare(hashed, raw string) bool {
	h.compares++
	return hashed == "pw:"+raw
}

func TestLoginConstantTimeCompareAndPasswordByteLimit(t *testing.T) {
	users := newMemUserRepo()
	tokens := &memTokenRepo{tokens: make(map[string]uuid.UUID)}
	uow := &recordingUoW{}
	hasher := &countingHasher{}
	svc := NewService(Deps{UoW: uow, Users: users, Tokens: tokens, Hasher: hasher, Issuer: &stubIssuer{}, Usernames: freeNames{}, GuestData: noGuestWork{}})

	if _, err := svc.Login(context.Background(), LoginCommand{
		Email:    "unknown@example.com",
		Password: "password-123",
	}); !errs.IsKind(err, errs.KindUnauthorized) {
		t.Fatalf("expected unauthorized error for unknown user, got %v", err)
	}
	if hasher.compares != 1 {
		t.Fatalf("expected dummy password compare on missing user to equalize timing, got %d compares", hasher.compares)
	}

	overLimit := "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" // 73 bytes
	if _, err := svc.Register(context.Background(), RegisterCommand{
		Name:     "Long Pw",
		Email:    "longpw@example.com",
		Password: overLimit,
	}); !errs.IsKind(err, errs.KindValidation) {
		t.Fatalf("expected validation error for >72 byte password, got %v", err)
	}
}
