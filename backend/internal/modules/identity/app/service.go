package app

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

const (
	refreshTokenTTL      = 30 * 24 * time.Hour
	guestRefreshTokenTTL = 90 * 24 * time.Hour
	// refreshReuseGrace is how long after first use a replayed refresh token is
	// treated as a concurrent refresh rather than token theft.
	refreshReuseGrace = 10 * time.Second
)

type RegisterCommand struct {
	Name          string
	Email         string
	Password      string
	CurrentUserID *uuid.UUID
	Locale        string
	// PermitEmail is asked before the confirm code is emailed; nil permits it.
	// Without the email the registration still succeeds.
	PermitEmail func() bool
}

type LoginCommand struct {
	Email         string
	Password      string
	CurrentUserID *uuid.UUID
	MergeGuest    bool
}

type AuthSession struct {
	AccessToken  string
	RefreshToken string
	User         domain.User
	// VerificationSent is set by Register when the confirm code was emailed.
	VerificationSent bool
}

// Service implements application use cases for the Identity bounded context.
type Service struct {
	uow       uow.UnitOfWork
	users     domain.UserRepository
	tokens    domain.RefreshTokenRepository
	hasher    domain.PasswordHasher
	issuer    domain.TokenIssuer
	transfer  domain.GuestDataTransfer
	agents    domain.AgentAccessRevoker
	usernames domain.UsernameRepository
	responses domain.StoredResponses
	// Set by WithEmail.
	challenges domain.ChallengeRepository
	codes      domain.CodeHasher
	notifier   domain.Notifier
	// Set by WithDailyCodeLimit.
	codeCounter    domain.CodeCounter
	dailyCodeLimit int
	now            func() time.Time
	// usernameSuffix ends generated usernames; tests fix it.
	usernameSuffix func() string
}

// Deps is what the service always needs. Everything in it takes part in who may
// reach an account or its data, so none of it is optional: a use case that misses
// one fails instead of skipping a step.
type Deps struct {
	UoW    uow.UnitOfWork
	Users  domain.UserRepository
	Tokens domain.RefreshTokenRepository
	Hasher domain.PasswordHasher
	Issuer domain.TokenIssuer
	// GuestData moves a guest's work into the account they sign in to.
	GuestData domain.GuestDataTransfer
	// Agents ends the account's agent tokens when its password is reset.
	Agents    domain.AgentAccessRevoker
	Usernames domain.UsernameRepository
	// Responses holds the stored answers of retried requests, which go with the account.
	Responses domain.StoredResponses
}

func NewService(deps Deps) *Service {
	return &Service{
		uow:       deps.UoW,
		users:     deps.Users,
		tokens:    deps.Tokens,
		hasher:    deps.Hasher,
		issuer:    deps.Issuer,
		transfer:  deps.GuestData,
		agents:    deps.Agents,
		usernames: deps.Usernames,
		responses: deps.Responses,
		now:       time.Now,

		usernameSuffix: domain.NewUsernameSuffix,
	}
}

// StartGuest lazily creates a server-backed anonymous user session.
func (s *Service) StartGuest(ctx context.Context) (AuthSession, error) {
	guest := domain.NewAnonymousUser()
	var session AuthSession
	err := s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		created, createErr := s.users.Create(txCtx, guest)
		if createErr != nil {
			return createErr
		}
		issued, tokenErr := s.issueSessionInTx(txCtx, created, uuid.New())
		if tokenErr != nil {
			return tokenErr
		}
		session = issued
		return nil
	})
	return session, err
}

func (s *Service) GuestSummary(ctx context.Context, userID uuid.UUID) (domain.GuestDataSummary, error) {
	return s.transfer.Summarize(ctx, userID)
}

var dummyBcryptHash = "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy"

func (s *Service) Register(ctx context.Context, cmd RegisterCommand) (AuthSession, error) {
	// CPU-bound bcrypt hashing runs outside the DB transaction so locks are held minimally.
	if len(cmd.Password) > 72 {
		return AuthSession{}, errs.Validation("PASSWORD_TOO_LONG", "Password must be at most 72 bytes")
	}
	if err := domain.ValidatePasswordInput(cmd.Name, cmd.Email, cmd.Password); err != nil {
		return AuthSession{}, err
	}
	pwHash, err := s.hasher.Hash(cmd.Password)
	if err != nil {
		return AuthSession{}, errs.Internal("HASH_ERROR", "Could not secure password", err)
	}
	email, err := domain.NormalizeEmail(cmd.Email)
	if err != nil {
		return AuthSession{}, err
	}
	cleanName, err := domain.CleanAccountName(cmd.Name)
	if err != nil {
		return AuthSession{}, err
	}

	var session AuthSession
	err = s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		if cmd.CurrentUserID != nil && *cmd.CurrentUserID != uuid.Nil {
			// A failed upgrade rolls this back with everything else.
			if revErr := s.revokeGuestTokens(txCtx, *cmd.CurrentUserID); revErr != nil {
				return revErr
			}
			existing, getErr := s.users.GetByIDForUpdate(txCtx, *cmd.CurrentUserID)
			if getErr == nil && existing.IsAnonymous {
				guestName := existing.Username
				if upErr := existing.Upgrade(cleanName, email, pwHash, time.Now().UTC()); upErr != nil {
					return upErr
				}
				if existing.Username != guestName {
					free, nameErr := s.freeUsername(txCtx, existing.ID, email, cleanName, existing.Username)
					if nameErr != nil {
						return nameErr
					}
					existing.Username = free
				}
				upgraded, saveErr := s.users.Upgrade(txCtx, existing)
				if saveErr != nil {
					return saveErr
				}
				issued, tokenErr := s.issueSessionInTx(txCtx, upgraded, uuid.New())
				if tokenErr != nil {
					return tokenErr
				}
				session = issued
				return nil
			}
			if getErr != nil && !errs.IsKind(getErr, errs.KindNotFound) {
				return getErr
			}
		}

		candidate, candErr := domain.NewCandidateUser(cleanName, email, cmd.Password, prehashedPassword{hash: pwHash})
		if candErr != nil {
			return candErr
		}
		free, nameErr := s.freeUsername(txCtx, uuid.Nil, email, cleanName, candidate.Username)
		if nameErr != nil {
			return nameErr
		}
		candidate.Username = free
		created, createErr := s.users.Create(txCtx, candidate)
		if createErr != nil {
			return createErr
		}
		issued, tokenErr := s.issueSessionInTx(txCtx, created, uuid.New())
		if tokenErr != nil {
			return tokenErr
		}
		session = issued
		return nil
	})
	// Outside the transaction, and never a reason to fail the registration: a
	// code that cannot be sent is logged by sendCode and can be asked for again.
	if err == nil && s.EmailEnabled() && (cmd.PermitEmail == nil || cmd.PermitEmail()) {
		session.VerificationSent = s.sendCode(ctx, session.User, domain.PurposeVerifyEmail, session.User.Email, cmd.Locale) == nil
	}
	return session, err
}

func (s *Service) Login(ctx context.Context, cmd LoginCommand) (AuthSession, error) {
	email := strings.TrimSpace(strings.ToLower(cmd.Email))
	if email == "" || cmd.Password == "" || len(cmd.Password) > 72 {
		return AuthSession{}, errs.Unauthorized("INVALID_CREDENTIALS", "Invalid email or password")
	}

	user, err := s.users.GetByEmail(ctx, email)
	if err != nil {
		if errs.IsKind(err, errs.KindNotFound) {
			// Equalize work factor with existing-user failures to prevent timing-based email enumeration.
			_ = s.hasher.Compare(dummyBcryptHash, cmd.Password)
			return AuthSession{}, errs.Unauthorized("INVALID_CREDENTIALS", "Invalid email or password")
		}
		return AuthSession{}, err
	}

	if authErr := user.Authenticate(cmd.Password, s.hasher); authErr != nil {
		return AuthSession{}, authErr
	}

	var session AuthSession
	err = s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		if cmd.CurrentUserID != nil && *cmd.CurrentUserID != uuid.Nil && *cmd.CurrentUserID != user.ID {
			if revErr := s.revokeGuestTokens(txCtx, *cmd.CurrentUserID); revErr != nil {
				return revErr
			}
			guest, getErr := s.users.GetByIDForUpdate(txCtx, *cmd.CurrentUserID)
			if getErr != nil && !errs.IsKind(getErr, errs.KindNotFound) {
				return getErr
			}
			if getErr == nil && guest.IsAnonymous {
				if cmd.MergeGuest {
					if trErr := s.transfer.TransferOwnership(txCtx, guest.ID, user.ID); trErr != nil {
						return trErr
					}
				}
				if delErr := s.users.DeleteByID(txCtx, guest.ID); delErr != nil {
					return delErr
				}
			}
		}

		// The password was checked before this transaction. Touch takes the user
		// row, which waits for a password reset in progress, so the read below
		// sees its result and an overlapping login with the old password fails.
		if touchErr := s.users.Touch(txCtx, user.ID); touchErr != nil {
			return touchErr
		}
		current, getErr := s.users.GetByID(txCtx, user.ID)
		if getErr != nil && !errs.IsKind(getErr, errs.KindNotFound) {
			return getErr
		}
		if getErr != nil || current.PasswordHash != user.PasswordHash {
			return errs.Unauthorized("INVALID_CREDENTIALS", "Invalid email or password")
		}
		// Touch may have waited for a session restart. The column's default is
		// this transaction's start, which is then before the cutoff, and the new
		// session's first refresh would be refused.
		var createdAt time.Time
		if cutoff := current.SessionsValidAfter; cutoff != nil {
			if createdAt = time.Now().UTC(); createdAt.Before(*cutoff) {
				createdAt = *cutoff
			}
		}
		issued, tokenErr := s.issueSession(txCtx, current, uuid.New(), createdAt)
		if tokenErr != nil {
			return tokenErr
		}
		session = issued
		return nil
	})
	return session, err
}

// revokeGuestTokens revokes the refresh tokens of userID if it is a guest, and
// does nothing for anyone else. Guest upgrade and merge call it before locking
// the guest's row: the lock order of a refresh, whose reverse deadlocks with one.
//
// The read takes no lock, so in a narrow race the guest is upgraded between it
// and the revocation, which then ends the new account's first refresh token:
// with two parallel registrations from one guest, or with a login that runs
// alongside a registration from that guest (the login merges and deletes
// nothing, the account no longer being a guest). Either way the same browser
// made both requests and keeps the later response's session.
func (s *Service) revokeGuestTokens(txCtx context.Context, userID uuid.UUID) error {
	user, err := s.users.GetByID(txCtx, userID)
	if errs.IsKind(err, errs.KindNotFound) {
		return nil
	}
	if err != nil || !user.IsAnonymous {
		return err
	}
	return s.tokens.RevokeAllByUser(txCtx, userID)
}

// Refresh rotates a refresh token atomically inside a UnitOfWork:
// if saving the new token fails, consuming the previous token rolls back cleanly.
//
// A token that was already consumed is a replay. Within refreshReuseGrace of the
// first use it is treated as a concurrent refresh (e.g. two tabs) and merely
// rejected; later it signals theft, so every session of the user is revoked.
// The revoke must survive, hence the callback returns nil and the error is
// produced after the transaction commits.
func (s *Service) Refresh(ctx context.Context, rawRefreshToken string) (AuthSession, error) {
	clean := strings.TrimSpace(rawRefreshToken)
	if clean == "" {
		return AuthSession{}, errs.Unauthorized("MISSING_TOKEN", "Refresh token required")
	}

	var session AuthSession
	reused := false
	err := s.uow.WithinTransaction(ctx, func(txCtx context.Context) error {
		now := time.Now().UTC()
		consumed, consumeErr := s.tokens.Consume(txCtx, s.issuer.HashRefreshToken(clean), now)
		if consumeErr != nil {
			if errs.IsKind(consumeErr, errs.KindNotFound) {
				// Missing, expired or revoked: the session is dead. Distinct from the
				// grace-window INVALID_TOKEN so clients know whether to clear cookies.
				return errs.Unauthorized("SESSION_EXPIRED", "Refresh session expired or revoked")
			}
			return consumeErr
		}
		if consumed.PreviouslyConsumedAt != nil {
			if now.Sub(*consumed.PreviouslyConsumedAt) <= refreshReuseGrace {
				return errs.Unauthorized("INVALID_TOKEN", "Refresh token expired or invalid")
			}
			if revokeErr := s.tokens.RevokeAllByUser(txCtx, consumed.UserID); revokeErr != nil {
				return revokeErr
			}
			reused = true
			return nil
		}

		// Write the user row before reading it: this waits for a session restart in
		// progress, so the read below sees its cutoff. Tokens are locked first
		// (Consume), users second.
		if touchErr := s.users.Touch(txCtx, consumed.UserID); touchErr != nil {
			return touchErr
		}
		user, userErr := s.users.GetByID(txCtx, consumed.UserID)
		if userErr != nil {
			if errs.IsKind(userErr, errs.KindNotFound) {
				return errs.Unauthorized("USER_NOT_FOUND", "User not found")
			}
			return userErr
		}
		// A refresh running while the sessions are ended can store a token the
		// revocation does not see; its creation time gives it away.
		if user.SessionsValidAfter != nil && consumed.CreatedAt.Before(*user.SessionsValidAfter) {
			return errs.Unauthorized("SESSION_EXPIRED", "Refresh session expired or revoked")
		}

		issued, issueErr := s.issueSessionInTx(txCtx, user, consumed.FamilyID)
		if issueErr != nil {
			return issueErr
		}
		session = issued
		return nil
	})
	if err != nil {
		return AuthSession{}, err
	}
	if reused {
		return AuthSession{}, errs.Unauthorized("TOKEN_REUSED", "Refresh token was already used; please sign in again")
	}
	return session, nil
}

func (s *Service) GetProfile(ctx context.Context, userID uuid.UUID) (domain.User, error) {
	return s.users.GetByID(ctx, userID)
}

func (s *Service) Logout(ctx context.Context, userID uuid.UUID) error {
	return s.tokens.RevokeAllByUser(ctx, userID)
}

// LogoutByRefreshToken is Logout for a browser whose access token has expired,
// which is most of those left alone for a while. False when the token is unknown:
// its session is already over.
func (s *Service) LogoutByRefreshToken(ctx context.Context, rawRefreshToken string) (bool, error) {
	return s.tokens.RevokeAllByToken(ctx, s.issuer.HashRefreshToken(strings.TrimSpace(rawRefreshToken)))
}

func (s *Service) CleanupInactiveGuests(ctx context.Context, olderThan time.Duration) (int64, error) {
	cutoff := time.Now().UTC().Add(-olderThan)
	return s.users.DeleteAnonymousInactive(ctx, cutoff)
}

// restartSessionsInTx ends every session of the user and starts a new one for the
// caller. txCtx must belong to a transaction.
//
// Tokens are revoked before the user row is written (lock order refresh_tokens,
// then users). The caller must therefore not lock or update the user row earlier
// in the same transaction, GetByIDForUpdate included; write it afterwards.
//
// voidCodes, unless nil, runs between the two, where the lock order has the
// user's codes.
//
// With authorize, the user row is locked after the revocation and each must
// accept it before the sessions are ended.
func (s *Service) restartSessionsInTx(
	txCtx context.Context,
	user domain.User,
	voidCodes func(txCtx context.Context, userID uuid.UUID) error,
	authorize ...func(locked domain.User) error,
) (AuthSession, error) {
	if err := s.tokens.RevokeAllByUser(txCtx, user.ID); err != nil {
		return AuthSession{}, err
	}
	if voidCodes != nil {
		if err := voidCodes(txCtx, user.ID); err != nil {
			return AuthSession{}, err
		}
	}
	if len(authorize) > 0 {
		locked, err := s.lockAccount(txCtx, user.ID, authorize...)
		if err != nil {
			return AuthSession{}, err
		}
		user = locked
	}
	// The revocation waited for any refresh in progress, so the cutoff read now
	// is later than everything such a refresh issued.
	cutoff, err := s.users.InvalidateSessions(txCtx, user.ID)
	if err != nil {
		return AuthSession{}, err
	}
	user.SessionsValidAfter = &cutoff
	// The column's default is the transaction's start, which is before the cutoff.
	return s.issueSession(txCtx, user, uuid.New(), cutoff)
}

func (s *Service) issueSessionInTx(ctx context.Context, user domain.User, familyID uuid.UUID) (AuthSession, error) {
	return s.issueSession(ctx, user, familyID, time.Time{})
}

// issueSession stores the refresh token as created at createdAt, or at the
// database's default when createdAt is zero.
func (s *Service) issueSession(ctx context.Context, user domain.User, familyID uuid.UUID, createdAt time.Time) (AuthSession, error) {
	now := time.Now().UTC()
	role := user.Role
	if role == "" {
		if user.IsAnonymous {
			role = "guest"
		} else {
			role = "user"
		}
	}
	// The cutoff comes from the database clock. Never date a token before it, or
	// clock skew would sign the new session out.
	issuedAt := now
	if user.SessionsValidAfter != nil && user.SessionsValidAfter.After(issuedAt) {
		issuedAt = *user.SessionsValidAfter
	}
	access, err := s.issuer.IssueAccessToken(user.ID, role, user.IsAnonymous, issuedAt)
	if err != nil {
		return AuthSession{}, errs.Internal("TOKEN_ERROR", "Could not issue access token", err)
	}
	rawRefresh, refreshHash, err := s.issuer.GenerateRefreshToken()
	if err != nil {
		return AuthSession{}, errs.Internal("TOKEN_ERROR", "Could not generate refresh token", err)
	}
	ttl := refreshTokenTTL
	if user.IsAnonymous {
		ttl = guestRefreshTokenTTL
	}
	if createdAt.IsZero() {
		err = s.tokens.Save(ctx, user.ID, familyID, refreshHash, now.Add(ttl))
	} else {
		err = s.tokens.SaveCreatedAt(ctx, user.ID, familyID, refreshHash, now.Add(ttl), createdAt)
	}
	if err != nil {
		return AuthSession{}, err
	}
	return AuthSession{
		AccessToken:  access,
		RefreshToken: rawRefresh,
		User:         user,
	}, nil
}

type prehashedPassword struct {
	hash string
}

func (p prehashedPassword) Hash(_ string) (string, error) { return p.hash, nil }
func (p prehashedPassword) Compare(_, _ string) bool      { return false }
