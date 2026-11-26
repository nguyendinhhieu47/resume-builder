package infra

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/agentaccess/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const tokenColumns = `
	id, user_id, kind, name, token_prefix, token_hash, scopes, document_id,
	client_name, last_used_at, expires_at, hard_expires_at, revoked_at, created_at
`

func scanToken(row pgx.Row) (domain.AgentToken, error) {
	var t domain.AgentToken
	var kind string
	err := row.Scan(
		&t.ID, &t.UserID, &kind, &t.Name, &t.TokenPrefix, &t.TokenHash, &t.Scopes,
		&t.DocumentID, &t.ClientName, &t.LastUsedAt, &t.ExpiresAt, &t.HardExpiresAt,
		&t.RevokedAt, &t.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.AgentToken{}, errs.NotFound("TOKEN_NOT_FOUND", "Agent token not found")
	}
	if err != nil {
		return domain.AgentToken{}, errs.Internal("DB_AGENT_TOKEN", "Agent token query failed", err)
	}
	t.Kind = domain.TokenKind(kind)
	if t.Scopes == nil {
		t.Scopes = []string{}
	}
	return t, nil
}

type PostgresTokenRepo struct {
	pool *pgxpool.Pool
}

var _ domain.TokenRepository = (*PostgresTokenRepo)(nil)

func NewPostgresTokenRepo(pool *pgxpool.Pool) *PostgresTokenRepo {
	return &PostgresTokenRepo{pool: pool}
}

func (r *PostgresTokenRepo) Create(ctx context.Context, t domain.AgentToken) (domain.AgentToken, error) {
	row := postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		INSERT INTO agent_tokens (
			user_id, kind, name, token_prefix, token_hash, scopes, document_id, expires_at, hard_expires_at
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		RETURNING `+tokenColumns,
		t.UserID, string(t.Kind), t.Name, t.TokenPrefix, t.TokenHash, t.Scopes,
		t.DocumentID, t.ExpiresAt, t.HardExpiresAt,
	)
	return scanToken(row)
}

func (r *PostgresTokenRepo) CountActiveByKind(ctx context.Context, userID uuid.UUID, kind domain.TokenKind) (int, error) {
	var count int
	err := postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		SELECT COUNT(*) FROM agent_tokens
		WHERE user_id = $1 AND kind = $2 AND revoked_at IS NULL
		  AND (expires_at IS NULL OR expires_at > NOW())
		  AND (hard_expires_at IS NULL OR hard_expires_at > NOW())
	`, userID, string(kind)).Scan(&count)
	if err != nil {
		return 0, errs.Internal("DB_COUNT_TOKENS", "Failed to count active tokens", err)
	}
	return count, nil
}

func (r *PostgresTokenRepo) ListByUserAndKind(ctx context.Context, userID uuid.UUID, kind domain.TokenKind) ([]domain.AgentToken, error) {
	rows, err := postgres.Executor(ctx, r.pool).Query(ctx, `
		SELECT `+tokenColumns+`
		FROM agent_tokens
		WHERE user_id = $1 AND kind = $2 AND revoked_at IS NULL
		ORDER BY created_at DESC
	`, userID, string(kind))
	if err != nil {
		return nil, errs.Internal("DB_LIST_TOKENS", "Failed to list agent tokens", err)
	}
	defer rows.Close()

	out := make([]domain.AgentToken, 0)
	for rows.Next() {
		tok, scanErr := scanToken(rows)
		if scanErr != nil {
			return nil, scanErr
		}
		out = append(out, tok)
	}
	if err := rows.Err(); err != nil {
		return nil, errs.Internal("DB_LIST_TOKENS", "Failed reading agent tokens", err)
	}
	return out, nil
}

func (r *PostgresTokenRepo) GetByHashWithOwner(ctx context.Context, tokenHash string) (domain.AgentToken, domain.TokenOwnerInfo, error) {
	var t domain.AgentToken
	var kind string
	var owner domain.TokenOwnerInfo
	err := postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		SELECT t.id, t.user_id, t.kind, t.name, t.token_prefix, t.token_hash, t.scopes, t.document_id,
		       t.client_name, t.last_used_at, t.expires_at, t.hard_expires_at, t.revoked_at, t.created_at,
		       u.role, u.is_anonymous
		FROM agent_tokens t
		JOIN users u ON u.id = t.user_id
		WHERE t.token_hash = $1
		LIMIT 1
	`, tokenHash).Scan(
		&t.ID, &t.UserID, &kind, &t.Name, &t.TokenPrefix, &t.TokenHash, &t.Scopes,
		&t.DocumentID, &t.ClientName, &t.LastUsedAt, &t.ExpiresAt, &t.HardExpiresAt,
		&t.RevokedAt, &t.CreatedAt, &owner.Role, &owner.IsAnonymous,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.AgentToken{}, domain.TokenOwnerInfo{}, errs.NotFound("TOKEN_NOT_FOUND", "Agent token not found")
	}
	if err != nil {
		return domain.AgentToken{}, domain.TokenOwnerInfo{}, errs.Internal("DB_GET_TOKEN", "Failed to lookup agent token", err)
	}
	t.Kind = domain.TokenKind(kind)
	if t.Scopes == nil {
		t.Scopes = []string{}
	}
	return t, owner, nil
}

func (r *PostgresTokenRepo) TouchUsage(ctx context.Context, tokenID uuid.UUID, lastUsedAt time.Time, nextExpiresAt *time.Time) error {
	_, err := postgres.Executor(ctx, r.pool).Exec(ctx, `
		UPDATE agent_tokens
		SET last_used_at = $2, expires_at = COALESCE($3, expires_at)
		WHERE id = $1
	`, tokenID, lastUsedAt, nextExpiresAt)
	return err
}

func (r *PostgresTokenRepo) SetClientNameIfEmpty(ctx context.Context, tokenID uuid.UUID, clientName string) error {
	_, err := postgres.Executor(ctx, r.pool).Exec(ctx, `
		UPDATE agent_tokens
		SET client_name = $2
		WHERE id = $1 AND (client_name IS NULL OR client_name = '')
	`, tokenID, clientName)
	return err
}

func (r *PostgresTokenRepo) Revoke(ctx context.Context, userID, tokenID uuid.UUID) error {
	tag, err := postgres.Executor(ctx, r.pool).Exec(ctx, `
		UPDATE agent_tokens
		SET revoked_at = NOW()
		WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
	`, tokenID, userID)
	if err != nil {
		return errs.Internal("DB_REVOKE_TOKEN", "Failed to revoke token", err)
	}
	if tag.RowsAffected() == 0 {
		return errs.NotFound("TOKEN_NOT_FOUND", "Agent token not found")
	}
	return nil
}

func (r *PostgresTokenRepo) RevokeAllByUser(ctx context.Context, userID uuid.UUID) error {
	_, err := postgres.Executor(ctx, r.pool).Exec(ctx, `
		UPDATE agent_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL
	`, userID)
	if err != nil {
		return errs.Internal("DB_REVOKE_TOKENS", "Failed to revoke user agent tokens", err)
	}
	return nil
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
	var out domain.AuditLog
	err := postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		INSERT INTO agent_audit_logs (user_id, token_id, client_name, tool_name, target_id, version_id, status)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, user_id, token_id, client_name, tool_name, target_id, version_id, status, created_at
	`, log.UserID, log.TokenID, log.ClientName, log.ToolName, log.TargetID, log.VersionID, log.Status).Scan(
		&out.ID, &out.UserID, &out.TokenID, &out.ClientName, &out.ToolName,
		&out.TargetID, &out.VersionID, &out.Status, &out.CreatedAt,
	)
	if err != nil {
		return domain.AuditLog{}, errs.Internal("DB_CREATE_AUDIT", "Failed to save audit log", err)
	}
	return out, nil
}

func (r *PostgresAuditRepo) ListByUser(ctx context.Context, userID uuid.UUID, limit int) ([]domain.AuditLog, error) {
	rows, err := postgres.Executor(ctx, r.pool).Query(ctx, `
		SELECT id, user_id, token_id, client_name, tool_name, target_id, version_id, status, created_at
		FROM agent_audit_logs
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, errs.Internal("DB_LIST_AUDITS", "Failed to list audit logs", err)
	}
	defer rows.Close()

	out := make([]domain.AuditLog, 0)
	for rows.Next() {
		var a domain.AuditLog
		if scanErr := rows.Scan(
			&a.ID, &a.UserID, &a.TokenID, &a.ClientName, &a.ToolName,
			&a.TargetID, &a.VersionID, &a.Status, &a.CreatedAt,
		); scanErr != nil {
			return nil, errs.Internal("DB_SCAN_AUDIT", "Failed scanning audit log", scanErr)
		}
		out = append(out, a)
	}
	if err := rows.Err(); err != nil {
		return nil, errs.Internal("DB_LIST_AUDITS", "Failed reading audit logs", err)
	}
	return out, nil
}
