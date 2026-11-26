package infra

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const userColumns = `
	id, email, username, password_hash, name, role, is_anonymous, avatar_url, totp_enabled, last_seen_at, upgraded_at, created_at, updated_at
`

func scanUser(row pgx.Row) (domain.User, error) {
	var out domain.User
	var emailPtr, pwPtr *string
	err := row.Scan(
		&out.ID, &emailPtr, &out.Username, &pwPtr, &out.Name,
		&out.Role, &out.IsAnonymous, &out.AvatarURL, &out.TotpEnabled,
		&out.LastSeenAt, &out.UpgradedAt, &out.CreatedAt, &out.UpdatedAt,
	)
	if err != nil {
		return domain.User{}, err
	}
	if emailPtr != nil {
		out.Email = *emailPtr
	}
	if pwPtr != nil {
		out.PasswordHash = *pwPtr
	}
	return out, nil
}

func nullIfEmpty(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

type PostgresUserRepo struct {
	pool *pgxpool.Pool
}

var _ domain.UserRepository = (*PostgresUserRepo)(nil)

func NewPostgresUserRepo(pool *pgxpool.Pool) *PostgresUserRepo {
	return &PostgresUserRepo{pool: pool}
}

func (r *PostgresUserRepo) Create(ctx context.Context, u domain.User) (domain.User, error) {
	role := u.Role
	if role == "" {
		role = "user"
	}
	out, err := scanUser(postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		INSERT INTO users (email, username, password_hash, name, role, is_anonymous)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING `+userColumns,
		nullIfEmpty(u.Email), u.Username, nullIfEmpty(u.PasswordHash), u.Name, role, u.IsAnonymous,
	))
	if err != nil {
		if postgres.IsUniqueViolation(err) {
			return domain.User{}, errs.Conflict("EMAIL_TAKEN", "Email already registered")
		}
		return domain.User{}, errs.Internal("DB_CREATE_USER", "Failed to create user", err)
	}
	return out, nil
}

func (r *PostgresUserRepo) GetByEmail(ctx context.Context, email string) (domain.User, error) {
	out, err := scanUser(postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		SELECT `+userColumns+` FROM users WHERE email = $1 AND is_anonymous = FALSE LIMIT 1
	`, email))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "User not found")
	}
	if err != nil {
		return domain.User{}, errs.Internal("DB_GET_USER", "Failed to query user by email", err)
	}
	return out, nil
}

func (r *PostgresUserRepo) GetByID(ctx context.Context, id uuid.UUID) (domain.User, error) {
	out, err := scanUser(postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		SELECT `+userColumns+` FROM users WHERE id = $1 LIMIT 1
	`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "User not found")
	}
	if err != nil {
		return domain.User{}, errs.Internal("DB_GET_USER", "Failed to query user by ID", err)
	}
	return out, nil
}

func (r *PostgresUserRepo) GetByIDForUpdate(ctx context.Context, id uuid.UUID) (domain.User, error) {
	out, err := scanUser(postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		SELECT `+userColumns+` FROM users WHERE id = $1 FOR UPDATE
	`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "User not found")
	}
	if err != nil {
		return domain.User{}, errs.Internal("DB_GET_USER", "Failed to lock user by ID", err)
	}
	return out, nil
}

func (r *PostgresUserRepo) Upgrade(ctx context.Context, u domain.User) (domain.User, error) {
	out, err := scanUser(postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		UPDATE users
		SET email = $2, username = $3, password_hash = $4, name = $5,
		    role = $6, is_anonymous = FALSE, upgraded_at = $7, updated_at = NOW(), last_seen_at = NOW()
		WHERE id = $1
		RETURNING `+userColumns,
		u.ID, u.Email, u.Username, u.PasswordHash, u.Name, u.Role, u.UpgradedAt,
	))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "User not found")
	}
	if err != nil {
		if postgres.IsUniqueViolation(err) {
			return domain.User{}, errs.Conflict("EMAIL_TAKEN", "Email already registered")
		}
		return domain.User{}, errs.Internal("DB_UPGRADE_USER", "Failed to upgrade guest account", err)
	}
	return out, nil
}

func (r *PostgresUserRepo) DeleteByID(ctx context.Context, id uuid.UUID) error {
	_, err := postgres.Executor(ctx, r.pool).Exec(ctx, `DELETE FROM users WHERE id = $1`, id)
	if err != nil {
		return errs.Internal("DB_DELETE_USER", "Failed to delete user", err)
	}
	return nil
}

func (r *PostgresUserRepo) Touch(ctx context.Context, id uuid.UUID) error {
	_, err := postgres.Executor(ctx, r.pool).Exec(ctx, `UPDATE users SET last_seen_at = NOW() WHERE id = $1`, id)
	if err != nil {
		return errs.Internal("DB_TOUCH_USER", "Failed to update user activity", err)
	}
	return nil
}

func (r *PostgresUserRepo) DeleteAnonymousInactive(ctx context.Context, before time.Time) (int64, error) {
	tag, err := postgres.Executor(ctx, r.pool).Exec(ctx, `
		DELETE FROM users WHERE is_anonymous = TRUE AND last_seen_at < $1
	`, before)
	if err != nil {
		return 0, errs.Internal("DB_CLEANUP_GUESTS", "Failed to delete inactive guest accounts", err)
	}
	return tag.RowsAffected(), nil
}

type PostgresRefreshTokenRepo struct {
	pool *pgxpool.Pool
}

var _ domain.RefreshTokenRepository = (*PostgresRefreshTokenRepo)(nil)

func NewPostgresRefreshTokenRepo(pool *pgxpool.Pool) *PostgresRefreshTokenRepo {
	return &PostgresRefreshTokenRepo{pool: pool}
}

func (r *PostgresRefreshTokenRepo) Save(ctx context.Context, userID uuid.UUID, tokenHash string, expiresAt time.Time) error {
	_, err := postgres.Executor(ctx, r.pool).Exec(ctx, `
		INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
		VALUES ($1, $2, $3)
	`, userID, tokenHash, expiresAt)
	if err != nil {
		return errs.Internal("DB_SAVE_REFRESH_TOKEN", "Failed to persist refresh token", err)
	}
	return nil
}

func (r *PostgresRefreshTokenRepo) Consume(ctx context.Context, tokenHash string) (uuid.UUID, error) {
	var userID uuid.UUID
	err := postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		DELETE FROM refresh_tokens
		WHERE token_hash = $1 AND expires_at > NOW()
		RETURNING user_id
	`, tokenHash).Scan(&userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, errs.NotFound("INVALID_TOKEN", "Refresh token expired or invalid")
	}
	if err != nil {
		return uuid.Nil, errs.Internal("DB_CONSUME_REFRESH_TOKEN", "Failed to consume refresh token", err)
	}
	return userID, nil
}

func (r *PostgresRefreshTokenRepo) RevokeAllByUser(ctx context.Context, userID uuid.UUID) error {
	_, err := postgres.Executor(ctx, r.pool).Exec(ctx, `DELETE FROM refresh_tokens WHERE user_id = $1`, userID)
	if err != nil {
		return errs.Internal("DB_REVOKE_REFRESH_TOKENS", "Failed to revoke user refresh tokens", err)
	}
	return nil
}
