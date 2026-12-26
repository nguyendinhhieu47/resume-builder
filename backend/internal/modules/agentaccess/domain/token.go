package domain

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

type TokenKind string

const (
	KindPAT  TokenKind = "pat"
	KindPair TokenKind = "pair"
)

const (
	ScopeDocsRead  = "documents:read"
	ScopeDocsWrite = "documents:write"
	ScopeAppsRead  = "applications:read"
	ScopeAppsWrite = "applications:write"
)

const (
	GuestMaxActivePairings = 2
	PairSlidingTTL         = 2 * time.Hour
	PairHardMaxTTL         = 24 * time.Hour
	// MaxNameLength is in characters, for the name of a token and of its client.
	MaxNameLength = 120
)

var allowedScopes = []string{
	ScopeDocsRead,
	ScopeDocsWrite,
	ScopeAppsRead,
	ScopeAppsWrite,
}

type AgentToken struct {
	ID            uuid.UUID
	UserID        uuid.UUID
	Kind          TokenKind
	Name          string
	TokenPrefix   string
	TokenHash     string
	Scopes        []string
	DocumentID    *uuid.UUID
	ClientName    *string
	LastUsedAt    *time.Time
	ExpiresAt     *time.Time
	HardExpiresAt *time.Time
	RevokedAt     *time.Time
	CreatedAt     time.Time
}

type AuditLog struct {
	ID         uuid.UUID
	UserID     uuid.UUID
	TokenID    *uuid.UUID
	ClientName *string
	ToolName   string
	TargetID   *uuid.UUID
	VersionID  *uuid.UUID
	Status     string
	CreatedAt  time.Time
}

// CutName trims a name and shortens one that is too long.
func CutName(raw string) string {
	name := []rune(strings.ToValidUTF8(strings.TrimSpace(raw), ""))
	return string(name[:min(len(name), MaxNameLength)])
}

func HashToken(raw string) string {
	sum := sha256.Sum256([]byte(strings.TrimSpace(raw)))
	return hex.EncodeToString(sum[:])
}

func NormalizeScopes(raw []string, fallback []string) ([]string, error) {
	if len(raw) == 0 {
		return slices.Clone(fallback), nil
	}
	seen := make(map[string]struct{}, len(raw))
	out := make([]string, 0, len(raw))
	for _, s := range raw {
		clean := strings.TrimSpace(s)
		if !slices.Contains(allowedScopes, clean) {
			return nil, errs.Validation("INVALID_SCOPE", "Unsupported agent scope: "+clean)
		}
		if _, ok := seen[clean]; !ok {
			seen[clean] = struct{}{}
			out = append(out, clean)
		}
	}
	return out, nil
}

func NewPairToken(userID uuid.UUID, name string, rawScopes []string, documentID *uuid.UUID, now time.Time) (AgentToken, string, error) {
	cleanName := CutName(name)
	if cleanName == "" {
		cleanName = "Workbench Agent Session"
	}
	scopes, err := NormalizeScopes(rawScopes, []string{ScopeDocsRead, ScopeDocsWrite})
	if err != nil {
		return AgentToken{}, "", err
	}
	rawBytes := make([]byte, 24)
	if _, err := rand.Read(rawBytes); err != nil {
		return AgentToken{}, "", errs.Internal("TOKEN_GEN_ERROR", "Failed to generate pairing token", err)
	}
	rawToken := "ezcv_pair_" + hex.EncodeToString(rawBytes)
	exp := now.Add(PairSlidingTTL)
	hardExp := now.Add(PairHardMaxTTL)

	return AgentToken{
		UserID:        userID,
		Kind:          KindPair,
		Name:          cleanName,
		TokenPrefix:   rawToken[:18],
		TokenHash:     HashToken(rawToken),
		Scopes:        scopes,
		DocumentID:    documentID,
		ExpiresAt:     &exp,
		HardExpiresAt: &hardExp,
	}, rawToken, nil
}

func NewPAT(userID uuid.UUID, name string, rawScopes []string, expiresInDays *int, now time.Time) (AgentToken, string, error) {
	cleanName := strings.TrimSpace(name)
	if n := utf8.RuneCountInString(cleanName); n < 2 || n > MaxNameLength {
		return AgentToken{}, "", errs.Validation("INVALID_TOKEN_NAME", "Token name must be between 2 and 120 characters")
	}
	scopes, err := NormalizeScopes(rawScopes, []string{ScopeDocsRead, ScopeDocsWrite, ScopeAppsRead, ScopeAppsWrite})
	if err != nil {
		return AgentToken{}, "", err
	}
	var expiresAt *time.Time
	if expiresInDays != nil && *expiresInDays > 0 {
		if *expiresInDays > 3650 {
			return AgentToken{}, "", errs.Validation("INVALID_EXPIRATION", "Token expiration cannot exceed 3650 days")
		}
		t := now.Add(time.Duration(*expiresInDays) * 24 * time.Hour)
		expiresAt = &t
	}
	rawBytes := make([]byte, 32)
	if _, err := rand.Read(rawBytes); err != nil {
		return AgentToken{}, "", errs.Internal("TOKEN_GEN_ERROR", "Failed to generate personal access token", err)
	}
	rawToken := "ezcv_pat_" + hex.EncodeToString(rawBytes)

	return AgentToken{
		UserID:      userID,
		Kind:        KindPAT,
		Name:        cleanName,
		TokenPrefix: rawToken[:17],
		TokenHash:   HashToken(rawToken),
		Scopes:      scopes,
		ExpiresAt:   expiresAt,
	}, rawToken, nil
}

func (t AgentToken) IsActive(now time.Time) bool {
	if t.RevokedAt != nil {
		return false
	}
	if t.ExpiresAt != nil && !now.Before(*t.ExpiresAt) {
		return false
	}
	if t.HardExpiresAt != nil && !now.Before(*t.HardExpiresAt) {
		return false
	}
	return true
}

func (t AgentToken) NextSlidingExpiry(now time.Time) *time.Time {
	if t.Kind != KindPair || t.HardExpiresAt == nil {
		return t.ExpiresAt
	}
	next := now.Add(PairSlidingTTL)
	if next.After(*t.HardExpiresAt) {
		next = *t.HardExpiresAt
	}
	return &next
}

type TokenOwnerInfo struct {
	Role        string
	IsAnonymous bool
}

type TokenRepository interface {
	Create(ctx context.Context, token AgentToken) (AgentToken, error)
	CountActiveByKind(ctx context.Context, userID uuid.UUID, kind TokenKind) (int, error)
	ListByUserAndKind(ctx context.Context, userID uuid.UUID, kind TokenKind) ([]AgentToken, error)
	GetByHashWithOwner(ctx context.Context, tokenHash string) (AgentToken, TokenOwnerInfo, error)
	TouchUsage(ctx context.Context, tokenID uuid.UUID, lastUsedAt time.Time, nextExpiresAt *time.Time) error
	SetClientNameIfEmpty(ctx context.Context, tokenID uuid.UUID, clientName string) error
	Revoke(ctx context.Context, userID, tokenID uuid.UUID) error
	RevokeAllByUser(ctx context.Context, userID uuid.UUID) error
}

type AuditRepository interface {
	Create(ctx context.Context, log AuditLog) (AuditLog, error)
	ListByUser(ctx context.Context, userID uuid.UUID, limit int) ([]AuditLog, error)
	// ListByUserSince returns entries strictly newer than since, oldest first.
	ListByUserSince(ctx context.Context, userID uuid.UUID, since time.Time, limit int) ([]AuditLog, error)
}
