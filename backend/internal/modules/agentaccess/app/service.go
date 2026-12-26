package app

import (
	"context"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/auth"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/uow"
)

type CreatePairingCommand struct {
	Name       string
	DocumentID *uuid.UUID
	Scopes     []string
}

type CreatePATCommand struct {
	Name          string
	Scopes        []string
	ExpiresInDays *int
}

type IssuedToken struct {
	Token    domain.AgentToken
	RawToken string
}

type DocumentOwnerChecker interface {
	IsDocumentOwnedBy(ctx context.Context, userID, docID uuid.UUID) (bool, error)
}

type Service struct {
	uow      uow.UnitOfWork
	tokens   domain.TokenRepository
	audits   domain.AuditRepository
	docOwner DocumentOwnerChecker
	nowFn    func() time.Time
}

func NewService(uow uow.UnitOfWork, tokens domain.TokenRepository, audits domain.AuditRepository, docOwner ...DocumentOwnerChecker) *Service {
	var checker DocumentOwnerChecker
	if len(docOwner) > 0 {
		checker = docOwner[0]
	}
	return &Service{
		uow:      uow,
		tokens:   tokens,
		audits:   audits,
		docOwner: checker,
		nowFn:    func() time.Time { return time.Now().UTC() },
	}
}

// User-facing use cases run inside s.uow.WithinUserTransaction (reads
// included), so Postgres row-level security backs the user_id filters.
// AuthenticateToken and RecordClientName belong to bearer-token
// authentication, before a user is known, and stay unscoped.

func (s *Service) CreatePairing(ctx context.Context, userID uuid.UUID, isGuest bool, cmd CreatePairingCommand) (IssuedToken, error) {
	var (
		saved domain.AgentToken
		raw   string
	)
	err := s.uow.WithinUserTransaction(ctx, userID, func(txCtx context.Context) error {
		if cmd.DocumentID != nil && *cmd.DocumentID != uuid.Nil && s.docOwner != nil {
			owned, ownErr := s.docOwner.IsDocumentOwnedBy(txCtx, userID, *cmd.DocumentID)
			if ownErr != nil {
				return ownErr
			}
			if !owned {
				return errs.NotFound("DOCUMENT_NOT_FOUND", "Target document was not found")
			}
		}
		tok, rawToken, tokErr := domain.NewPairToken(userID, cmd.Name, cmd.Scopes, cmd.DocumentID, s.nowFn())
		if tokErr != nil {
			return tokErr
		}
		raw = rawToken
		if isGuest {
			active, countErr := s.tokens.CountActiveByKind(txCtx, userID, domain.KindPair)
			if countErr != nil {
				return countErr
			}
			if active >= domain.GuestMaxActivePairings {
				return errs.Forbidden("GUEST_PAIRING_LIMIT", "Guest sessions allow up to 2 active agent pairings at once. Disconnect an old pairing or create an account.", map[string]any{
					"limit": domain.GuestMaxActivePairings,
				})
			}
		}
		created, createErr := s.tokens.Create(txCtx, tok)
		if createErr != nil {
			return createErr
		}
		saved = created
		return nil
	})
	if err != nil {
		return IssuedToken{}, err
	}
	return IssuedToken{Token: saved, RawToken: raw}, nil
}

func (s *Service) ListPairings(ctx context.Context, userID uuid.UUID) ([]domain.AgentToken, error) {
	return uow.InUserTransaction(ctx, s.uow, userID, func(txCtx context.Context) ([]domain.AgentToken, error) {
		return s.tokens.ListByUserAndKind(txCtx, userID, domain.KindPair)
	})
}

func (s *Service) CreatePAT(ctx context.Context, userID uuid.UUID, isGuest bool, cmd CreatePATCommand) (IssuedToken, error) {
	if isGuest {
		return IssuedToken{}, errs.Forbidden("GUEST_PAT_FORBIDDEN", "Create an account to generate long-lived Personal Access Tokens", nil)
	}
	now := s.nowFn()
	tok, raw, err := domain.NewPAT(userID, cmd.Name, cmd.Scopes, cmd.ExpiresInDays, now)
	if err != nil {
		return IssuedToken{}, err
	}
	saved, err := uow.InUserTransaction(ctx, s.uow, userID, func(txCtx context.Context) (domain.AgentToken, error) {
		return s.tokens.Create(txCtx, tok)
	})
	if err != nil {
		return IssuedToken{}, err
	}
	return IssuedToken{Token: saved, RawToken: raw}, nil
}

func (s *Service) ListPATs(ctx context.Context, userID uuid.UUID) ([]domain.AgentToken, error) {
	return uow.InUserTransaction(ctx, s.uow, userID, func(txCtx context.Context) ([]domain.AgentToken, error) {
		return s.tokens.ListByUserAndKind(txCtx, userID, domain.KindPAT)
	})
}

func (s *Service) RevokeToken(ctx context.Context, userID, tokenID uuid.UUID) error {
	return s.uow.WithinUserTransaction(ctx, userID, func(txCtx context.Context) error {
		return s.tokens.Revoke(txCtx, userID, tokenID)
	})
}

// tokenTouchInterval bounds how often AuthenticateToken writes token usage.
const tokenTouchInterval = time.Minute

// AuthenticateToken implements middleware.AgentTokenAuthenticator for ezcv_pair_* and ezcv_pat_* bearer tokens.
func (s *Service) AuthenticateToken(ctx context.Context, rawToken string) (auth.Principal, error) {
	clean := strings.TrimSpace(rawToken)
	if clean == "" {
		return auth.Principal{}, errs.Unauthorized("UNAUTHORIZED", "Missing agent token")
	}
	tok, owner, err := s.tokens.GetByHashWithOwner(ctx, domain.HashToken(clean))
	if errs.IsKind(err, errs.KindNotFound) {
		return auth.Principal{}, errs.Unauthorized("UNAUTHORIZED", "Invalid agent token")
	}
	if err != nil {
		return auth.Principal{}, err // Not the token's fault: pairing again would not help.
	}
	now := s.nowFn()
	if !tok.IsActive(now) {
		return auth.Principal{}, errs.Unauthorized("TOKEN_EXPIRED", "Agent token is expired or revoked")
	}
	// Throttled: one usage write per token per minute is enough for last-used and sliding expiry.
	if tok.LastUsedAt == nil || now.Sub(*tok.LastUsedAt) >= tokenTouchInterval {
		if err := s.tokens.TouchUsage(ctx, tok.ID, now, tok.NextSlidingExpiry(now)); err != nil {
			slog.WarnContext(ctx, "agent token not extended; it may expire early", "tokenId", tok.ID, "err", err)
		}
	}

	clientName := ""
	if tok.ClientName != nil {
		clientName = *tok.ClientName
	}
	tid := tok.ID
	return auth.Principal{
		UserID:      tok.UserID,
		Role:        owner.Role,
		IsAnonymous: owner.IsAnonymous,
		AuthType:    string(tok.Kind),
		TokenID:     &tid,
		ClientName:  clientName,
		Scopes:      tok.Scopes,
		DocumentID:  tok.DocumentID,
	}, nil
}

func (s *Service) RecordClientName(ctx context.Context, tokenID uuid.UUID, clientName string) {
	clean := domain.CutName(clientName)
	if clean == "" || tokenID == uuid.Nil {
		return
	}
	_ = s.tokens.SetClientNameIfEmpty(ctx, tokenID, clean)
}

func (s *Service) RecordAudit(ctx context.Context, entry domain.AuditLog) {
	if s.audits == nil || entry.UserID == uuid.Nil {
		return
	}
	if entry.Status == "" {
		entry.Status = "ok"
	}
	err := s.uow.WithinUserTransaction(ctx, entry.UserID, func(txCtx context.Context) error {
		_, err := s.audits.Create(txCtx, entry)
		return err
	})
	if err != nil {
		// The tool call itself succeeded; a lost audit row only hides it from
		// the activity feed (and the editor's refresh notice), so log and go on.
		slog.WarnContext(ctx, "record agent audit log failed",
			"userId", entry.UserID, "tool", entry.ToolName, "status", entry.Status, "err", err)
	}
}

// ListAuditLogsSince returns audit entries strictly newer than since, oldest
// first, so clients can poll for new agent activity with an indexed cursor.
func (s *Service) ListAuditLogsSince(ctx context.Context, userID uuid.UUID, since time.Time, limit int) ([]domain.AuditLog, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	return uow.InUserTransaction(ctx, s.uow, userID, func(txCtx context.Context) ([]domain.AuditLog, error) {
		return s.audits.ListByUserSince(txCtx, userID, since, limit)
	})
}

func (s *Service) ListAuditLogs(ctx context.Context, userID uuid.UUID, limit int) ([]domain.AuditLog, error) {
	if limit <= 0 || limit > 100 {
		limit = 30
	}
	return uow.InUserTransaction(ctx, s.uow, userID, func(txCtx context.Context) ([]domain.AuditLog, error) {
		return s.audits.ListByUser(txCtx, userID, limit)
	})
}
