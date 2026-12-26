package domain

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"net/mail"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

var nonAlnumRe = regexp.MustCompile(`[^a-z0-9]+`)

// User is the Aggregate Root of the Identity bounded context.
type User struct {
	ID           uuid.UUID
	Email        string
	Username     string
	PasswordHash string
	Name         string
	Role         string
	IsAnonymous  bool
	AvatarURL    *string
	TotpEnabled  bool
	LastSeenAt   time.Time
	UpgradedAt   *time.Time
	CreatedAt    time.Time
	UpdatedAt    time.Time
	// EmailVerifiedAt is nil until the address has been confirmed.
	EmailVerifiedAt *time.Time
	// SessionsValidAfter is the session cutoff: tokens issued earlier are refused.
	SessionsValidAfter *time.Time
}

type GuestDataSummary struct {
	DocumentsCount    int
	ApplicationsCount int
}

// maxEmailLength is what the column holds, and more than any mail server takes.
const maxEmailLength = 255

// NormalizeEmail canonicalizes an email address and validates its RFC 5322 syntax.
func NormalizeEmail(raw string) (string, error) {
	clean := strings.TrimSpace(strings.ToLower(raw))
	addr, err := mail.ParseAddress(clean)
	if err != nil || addr.Address != clean || !strings.Contains(clean, "@") || utf8.RuneCountInString(clean) > maxEmailLength {
		return "", errs.Validation("VALIDATION_ERROR", "Valid email address is required")
	}
	return clean, nil
}

// NewAnonymousUser creates a server-backed guest identity with no email or password credentials.
func NewAnonymousUser() User {
	suffix := make([]byte, 4)
	_, _ = rand.Read(suffix)
	return User{
		Username:    "guest-" + hex.EncodeToString(suffix),
		Name:        "Guest",
		Role:        "guest",
		IsAnonymous: true,
	}
}

// NewCandidateUser enforces registration domain invariants before persistence.
func NewCandidateUser(name, rawEmail, rawPassword string, hasher PasswordHasher) (User, error) {
	cleanName, email, err := validateRegistrationFields(name, rawEmail, rawPassword)
	if err != nil {
		return User{}, err
	}

	pwHash, err := hasher.Hash(rawPassword)
	if err != nil {
		return User{}, errs.Internal("HASH_ERROR", "Could not secure password", err)
	}

	return User{
		Email:        email,
		Username:     GenerateUsername(email, cleanName, NewUsernameSuffix()),
		PasswordHash: pwHash,
		Name:         cleanName,
		Role:         "user",
		IsAnonymous:  false,
	}, nil
}

// Upgrade converts an anonymous guest aggregate in-place into a registered user, preserving its ID.
func (u *User) Upgrade(name, rawEmail, pwHash string, now time.Time) error {
	if !u.IsAnonymous {
		return errs.Conflict("ALREADY_REGISTERED", "This session is already linked to a registered account")
	}
	cleanName, err := CleanAccountName(name)
	if err != nil {
		return err
	}
	email, err := NormalizeEmail(rawEmail)
	if err != nil {
		return err
	}
	if pwHash == "" {
		return errs.Internal("HASH_ERROR", "Password hash is required", nil)
	}

	u.Name = cleanName
	u.Email = email
	u.PasswordHash = pwHash
	u.Role = "user"
	u.IsAnonymous = false
	u.UpgradedAt = &now
	if strings.HasPrefix(u.Username, "guest-") || u.Username == "" {
		u.Username = GenerateUsername(email, cleanName, NewUsernameSuffix())
	}
	return nil
}

func validateRegistrationFields(name, rawEmail, rawPassword string) (string, string, error) {
	cleanName, err := CleanAccountName(name)
	if err != nil {
		return "", "", err
	}
	email, err := NormalizeEmail(rawEmail)
	if err != nil {
		return "", "", err
	}
	if err := ValidateNewPassword(rawPassword); err != nil {
		return "", "", err
	}
	return cleanName, email, nil
}

// CleanAccountName trims a name set at registration or on the account page and
// holds it to 2-100 characters.
func CleanAccountName(raw string) (string, error) {
	name := strings.TrimSpace(raw)
	if n := utf8.RuneCountInString(name); n < 2 || n > 100 {
		return "", errs.Validation("VALIDATION_ERROR", "Name must be 2 to 100 characters")
	}
	return name, nil
}

// ValidatePasswordInput validates raw password bounds before CPU-bound hashing.
func ValidatePasswordInput(name, rawEmail, rawPassword string) error {
	_, _, err := validateRegistrationFields(name, rawEmail, rawPassword)
	return err
}

// ValidateNewPassword holds a password being set, at registration or later, to 8
// characters at least and 72 bytes, bcrypt's limit, at most.
func ValidateNewPassword(raw string) error {
	if len(raw) > 72 {
		return errs.Validation("PASSWORD_TOO_LONG", "Password must be at most 72 bytes")
	}
	if utf8.RuneCountInString(raw) < 8 {
		return errs.Validation("VALIDATION_ERROR", "Password must be at least 8 characters")
	}
	return nil
}

// Authenticate verifies a candidate password against the aggregate's stored hash.
func (u User) Authenticate(rawPassword string, hasher PasswordHasher) error {
	if u.IsAnonymous || u.PasswordHash == "" {
		return errs.Unauthorized("INVALID_CREDENTIALS", "Invalid email or password")
	}
	if rawPassword == "" || !hasher.Compare(u.PasswordHash, rawPassword) {
		return errs.Unauthorized("INVALID_CREDENTIALS", "Invalid email or password")
	}
	return nil
}

func usernameBase(email, name string) string {
	base := strings.Split(email, "@")[0]
	if base == "" {
		base = strings.ToLower(name)
	}
	slug := strings.Trim(nonAlnumRe.ReplaceAllString(base, "-"), "-")
	if slug == "" {
		slug = "user"
	}
	return slug
}

// GenerateUsername is the name an account starts with: its address's local part
// plus suffix, no longer than a name someone may choose.
func GenerateUsername(email, name, suffix string) string {
	base := usernameBase(email, name)
	base = strings.TrimRight(base[:min(len(base), MaxUsernameLength-len(suffix)-1)], "-")
	return base + "-" + suffix
}

// NewUsernameSuffix is the random end of a generated username.
func NewUsernameSuffix() string {
	suffix := make([]byte, 2)
	_, _ = rand.Read(suffix)
	return hex.EncodeToString(suffix)
}

// ── Domain Ports (Interfaces owned by the Domain layer) ─────────────────────

type PasswordHasher interface {
	Hash(raw string) (string, error)
	Compare(hashed, raw string) bool
}

type TokenIssuer interface {
	IssueAccessToken(userID uuid.UUID, role string, isAnonymous bool, now time.Time) (string, error)
	GenerateRefreshToken() (rawToken string, tokenHash string, err error)
	HashRefreshToken(rawToken string) string
}

type UserRepository interface {
	Create(ctx context.Context, user User) (User, error)
	GetByEmail(ctx context.Context, email string) (User, error)
	GetByID(ctx context.Context, id uuid.UUID) (User, error)
	GetByIDForUpdate(ctx context.Context, id uuid.UUID) (User, error)
	Upgrade(ctx context.Context, user User) (User, error)
	DeleteByID(ctx context.Context, id uuid.UUID) error
	Touch(ctx context.Context, id uuid.UUID) error
	// InvalidateSessions sets the session cutoff to the database's current time
	// (the moment of writing, not the transaction's start) and returns it.
	//
	// Lock order is refresh_tokens first, users second, as in a refresh: inside a
	// transaction call RefreshTokenRepository.RevokeAllByUser before this, and do
	// not lock or update the user row before that revocation.
	InvalidateSessions(ctx context.Context, userID uuid.UUID) (time.Time, error)
	// DeleteAnonymousInactive works in batches and returns how many are gone, also
	// when it was cut short; the next run goes on from there.
	DeleteAnonymousInactive(ctx context.Context, before time.Time) (int64, error)
	// MarkEmailVerified confirms email if it still is the user's address and is
	// unconfirmed; false otherwise.
	MarkEmailVerified(ctx context.Context, userID uuid.UUID, email string, at time.Time) (bool, error)
	// ResetPassword stores the new hash and, since the code proved the address,
	// confirms it; false when email no longer is the user's address.
	ResetPassword(ctx context.Context, userID uuid.UUID, email, passwordHash string, at time.Time) (bool, error)
	UpdateProfile(ctx context.Context, userID uuid.UUID, name, username string) (User, error)
	// ChangeEmail sets a new address, confirmed at at; a Conflict EMAIL_TAKEN
	// when another account has it.
	ChangeEmail(ctx context.Context, userID uuid.UUID, email string, at time.Time) error
	ChangePassword(ctx context.Context, userID uuid.UUID, passwordHash string) error
}

// StoredResponses are answers kept for replaying retried requests; they hold
// the user's data.
type StoredResponses interface {
	DeleteByUser(ctx context.Context, userID uuid.UUID) error
}

// AgentAccessRevoker ends every agent token (personal access and pairing) of a user.
type AgentAccessRevoker interface {
	RevokeAllByUser(ctx context.Context, userID uuid.UUID) error
}

// ConsumedRefreshToken describes a refresh token that was just presented.
// PreviouslyConsumedAt is nil on first use and holds the first-use time on replay.
type ConsumedRefreshToken struct {
	UserID               uuid.UUID
	FamilyID             uuid.UUID
	PreviouslyConsumedAt *time.Time
	// CreatedAt is when the token was issued, on the database clock.
	CreatedAt time.Time
}

type RefreshTokenRepository interface {
	Save(ctx context.Context, userID, familyID uuid.UUID, tokenHash string, expiresAt time.Time) error
	// Consume locks the token row, marks it consumed (only if not already) and returns
	// the prior consumed_at. NotFound if the token is missing or expired.
	Consume(ctx context.Context, tokenHash string, now time.Time) (ConsumedRefreshToken, error)
	// SaveCreatedAt is Save with an explicit issue time, for the session that
	// replaces revoked ones: it must not be older than the session cutoff.
	SaveCreatedAt(ctx context.Context, userID, familyID uuid.UUID, tokenHash string, expiresAt, createdAt time.Time) error
	// RevokeAllByUser locks the user's refresh tokens. Lock order is refresh_tokens
	// first, users second, as in a refresh: a transaction that also locks or
	// updates the user row (GetByIDForUpdate, InvalidateSessions, a password
	// change) must do so after this call, or it can deadlock with a refresh.
	RevokeAllByUser(ctx context.Context, userID uuid.UUID) error
	// RevokeAllByToken is RevokeAllByUser for the user this token was issued to,
	// also when it has been used. False when the token is unknown.
	RevokeAllByToken(ctx context.Context, tokenHash string) (bool, error)
	DeleteExpired(ctx context.Context, now time.Time) (int64, error)
}

// GuestDataTransfer abstracts cross-context ownership migration when a guest logs into an existing account.
type GuestDataTransfer interface {
	Summarize(ctx context.Context, userID uuid.UUID) (GuestDataSummary, error)
	TransferOwnership(ctx context.Context, fromUserID, toUserID uuid.UUID) error
}
