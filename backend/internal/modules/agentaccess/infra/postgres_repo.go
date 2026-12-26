package infra

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/infra/sqlcgen"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func toDomainAgentToken(row sqlcgen.AgentToken) domain.AgentToken {
	scopes := row.Scopes
	if scopes == nil {
		scopes = []string{}
	}
	return domain.AgentToken{
		ID:            row.ID,
		UserID:        row.UserID,
		Kind:          domain.TokenKind(row.Kind),
		Name:          row.Name,
		TokenPrefix:   row.TokenPrefix,
		TokenHash:     row.TokenHash,
		Scopes:        scopes,
		DocumentID:    row.DocumentID,
		ClientName:    row.ClientName,
		LastUsedAt:    row.LastUsedAt,
		ExpiresAt:     row.ExpiresAt,
		HardExpiresAt: row.HardExpiresAt,
		RevokedAt:     row.RevokedAt,
		CreatedAt:     row.CreatedAt,
	}
}

func toDomainAuditLog(row sqlcgen.AgentAuditLog) domain.AuditLog {
	return domain.AuditLog{
		ID:         row.ID,
		UserID:     row.UserID,
		TokenID:    row.TokenID,
		ClientName: row.ClientName,
		ToolName:   row.ToolName,
		TargetID:   row.TargetID,
		VersionID:  row.VersionID,
		Status:     row.Status,
		CreatedAt:  row.CreatedAt,
	}
}

type PostgresTokenRepo struct {
	pool *pgxpool.Pool
}

var _ domain.TokenRepository = (*PostgresTokenRepo)(nil)

func NewPostgresTokenRepo(pool *pgxpool.Pool) *PostgresTokenRepo {
	return &PostgresTokenRepo{pool: pool}
}

func (r *PostgresTokenRepo) Create(ctx context.Context, t domain.AgentToken) (domain.AgentToken, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).CreateAgentToken(ctx, sqlcgen.CreateAgentTokenParams{
		UserID:        t.UserID,
		Kind:          string(t.Kind),
		Name:          t.Name,
		TokenPrefix:   t.TokenPrefix,
		TokenHash:     t.TokenHash,
		Scopes:        t.Scopes,
		DocumentID:    t.DocumentID,
		ExpiresAt:     t.ExpiresAt,
		HardExpiresAt: t.HardExpiresAt,
	})
	if err != nil {
		return domain.AgentToken{}, errs.Internal("DB_AGENT_TOKEN", "Agent token query failed", err)
	}
	return toDomainAgentToken(row), nil
}

func (r *PostgresTokenRepo) CountActiveByKind(ctx context.Context, userID uuid.UUID, kind domain.TokenKind) (int, error) {
	count, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).CountActiveAgentTokensByKind(ctx, sqlcgen.CountActiveAgentTokensByKindParams{
		UserID: userID,
		Kind:   string(kind),
	})
	if err != nil {
		return 0, errs.Internal("DB_COUNT_TOKENS", "Failed to count active tokens", err)
	}
	return int(count), nil
}

func (r *PostgresTokenRepo) ListByUserAndKind(ctx context.Context, userID uuid.UUID, kind domain.TokenKind) ([]domain.AgentToken, error) {
	rows, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).ListAgentTokensByUserAndKind(ctx, sqlcgen.ListAgentTokensByUserAndKindParams{
		UserID: userID,
		Kind:   string(kind),
	})
	if err != nil {
		return nil, errs.Internal("DB_LIST_TOKENS", "Failed to list agent tokens", err)
	}
	out := make([]domain.AgentToken, 0, len(rows))
	for _, row := range rows {
		out = append(out, toDomainAgentToken(row))
	}
	return out, nil
}

func (r *PostgresTokenRepo) GetByHashWithOwner(ctx context.Context, tokenHash string) (domain.AgentToken, domain.TokenOwnerInfo, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).GetAgentTokenByHashWithOwner(ctx, tokenHash)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.AgentToken{}, domain.TokenOwnerInfo{}, errs.NotFound("TOKEN_NOT_FOUND", "Agent token not found")
	}
	if err != nil {
		return domain.AgentToken{}, domain.TokenOwnerInfo{}, errs.Internal("DB_GET_TOKEN", "Failed to lookup agent token", err)
	}
	scopes := row.Scopes
	if scopes == nil {
		scopes = []string{}
	}
	tok := domain.AgentToken{
		ID:            row.ID,
		UserID:        row.UserID,
		Kind:          domain.TokenKind(row.Kind),
		Name:          row.Name,
		TokenPrefix:   row.TokenPrefix,
		TokenHash:     row.TokenHash,
		Scopes:        scopes,
		DocumentID:    row.DocumentID,
		ClientName:    row.ClientName,
		LastUsedAt:    row.LastUsedAt,
		ExpiresAt:     row.ExpiresAt,
		HardExpiresAt: row.HardExpiresAt,
		RevokedAt:     row.RevokedAt,
		CreatedAt:     row.CreatedAt,
	}
	owner := domain.TokenOwnerInfo{
		Role:        row.OwnerRole,
		IsAnonymous: row.OwnerIsAnonymous,
	}
	return tok, owner, nil
}

func (r *PostgresTokenRepo) TouchUsage(ctx context.Context, tokenID uuid.UUID, lastUsedAt time.Time, nextExpiresAt *time.Time) error {
	return sqlcgen.New(postgres.Executor(ctx, r.pool)).TouchAgentTokenUsage(ctx, sqlcgen.TouchAgentTokenUsageParams{
		ID:            tokenID,
		LastUsedAt:    &lastUsedAt,
		NextExpiresAt: nextExpiresAt,
	})
}

func (r *PostgresTokenRepo) SetClientNameIfEmpty(ctx context.Context, tokenID uuid.UUID, clientName string) error {
	return sqlcgen.New(postgres.Executor(ctx, r.pool)).SetAgentTokenClientNameIfEmpty(ctx, sqlcgen.SetAgentTokenClientNameIfEmptyParams{
		ID:         tokenID,
		ClientName: &clientName,
	})
}

func (r *PostgresTokenRepo) Revoke(ctx context.Context, userID, tokenID uuid.UUID) error {
	rows, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).RevokeAgentToken(ctx, sqlcgen.RevokeAgentTokenParams{
		ID:     tokenID,
		UserID: userID,
	})
	if err != nil {
		return errs.Internal("DB_REVOKE_TOKEN", "Failed to revoke token", err)
	}
	if rows == 0 {
		return errs.NotFound("TOKEN_NOT_FOUND", "Agent token not found")
	}
	return nil
}

func (r *PostgresTokenRepo) RevokeAllByUser(ctx context.Context, userID uuid.UUID) error {
	err := sqlcgen.New(postgres.Executor(ctx, r.pool)).RevokeAllAgentTokensByUser(ctx, userID)
	if err != nil {
		return errs.Internal("DB_REVOKE_TOKENS", "Failed to revoke user agent tokens", err)
	}
	return nil
}

// DeleteEndedPairings removes the pairings whose longest possible life ended
// before the given time.
func (r *PostgresTokenRepo) DeleteEndedPairings(ctx context.Context, before time.Time) (int64, error) {
	n, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).DeleteEndedPairings(ctx, &before)
	if err != nil {
		return 0, errs.Internal("DB_DELETE_TOKENS", "Failed to delete ended pairings", err)
	}
	return n, nil
}

// ── Audit Repository ────────────────────────────────────────────────────────

type PostgresAuditRepo struct {
	pool *pgxpool.Pool
}

var _ domain.AuditRepository = (*PostgresAuditRepo)(nil)

func NewPostgresAuditRepo(pool *pgxpool.Pool) *PostgresAuditRepo {
	return &PostgresAuditRepo{pool: pool}
}

func (r *PostgresAuditRepo) Create(ctx context.Context, log domain.AuditLog) (domain.AuditLog, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).CreateAgentAuditLog(ctx, sqlcgen.CreateAgentAuditLogParams{
		UserID:     log.UserID,
		TokenID:    log.TokenID,
		ClientName: log.ClientName,
		ToolName:   log.ToolName,
		TargetID:   log.TargetID,
		VersionID:  log.VersionID,
		Status:     log.Status,
	})
	if err != nil {
		return domain.AuditLog{}, errs.Internal("DB_CREATE_AUDIT", "Failed to save audit log", err)
	}
	return toDomainAuditLog(row), nil
}

func (r *PostgresAuditRepo) ListByUserSince(ctx context.Context, userID uuid.UUID, since time.Time, limit int) ([]domain.AuditLog, error) {
	rows, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).ListAgentAuditLogsByUserSince(ctx, sqlcgen.ListAgentAuditLogsByUserSinceParams{
		UserID:    userID,
		CreatedAt: since,
		Limit:     int32(limit), //nolint:gosec // limit is a small page size bounded by the caller
	})
	if err != nil {
		return nil, errs.Internal("DB_LIST_AUDITS", "Failed to list audit logs", err)
	}
	out := make([]domain.AuditLog, 0, len(rows))
	for _, row := range rows {
		out = append(out, toDomainAuditLog(row))
	}
	return out, nil
}

func (r *PostgresAuditRepo) ListByUser(ctx context.Context, userID uuid.UUID, limit int) ([]domain.AuditLog, error) {
	rows, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).ListAgentAuditLogsByUser(ctx, sqlcgen.ListAgentAuditLogsByUserParams{
		UserID: userID,
		Limit:  int32(limit), //nolint:gosec // limit is a small page size bounded by the caller
	})
	if err != nil {
		return nil, errs.Internal("DB_LIST_AUDITS", "Failed to list audit logs", err)
	}
	out := make([]domain.AuditLog, 0, len(rows))
	for _, row := range rows {
		out = append(out, toDomainAuditLog(row))
	}
	return out, nil
}

func (r *PostgresAuditRepo) DeleteBefore(ctx context.Context, before time.Time) (int64, error) {
	n, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).DeleteAgentAuditLogsBefore(ctx, before)
	if err != nil {
		return 0, errs.Internal("DB_DELETE_AUDITS", "Failed to delete old audit logs", err)
	}
	return n, nil
}
