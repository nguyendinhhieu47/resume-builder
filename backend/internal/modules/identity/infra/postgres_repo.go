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

type PostgresUserRepo struct {
	pool *pgxpool.Pool
}

var _ domain.UserRepository = (*PostgresUserRepo)(nil)

func NewPostgresUserRepo(pool *pgxpool.Pool) *PostgresUserRepo {
	return &PostgresUserRepo{pool: pool}
}

func (r *PostgresUserRepo) Create(ctx context.Context, u domain.User) (domain.User, error) {
	var out domain.User
	err := postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		INSERT INTO users (email, username, password_hash, name)
		VALUES ($1, $2, $3, $4)
		RETURNING id, email, username, password_hash, name, role, avatar_url, totp_enabled, created_at, updated_at
	`, u.Email, u.Username, u.PasswordHash, u.Name).Scan(
		&out.ID, &out.Email, &out.Username, &out.PasswordHash, &out.Name,
		&out.Role, &out.AvatarURL, &out.TotpEnabled, &out.CreatedAt, &out.UpdatedAt,
	)
	if err != nil {
		if postgres.IsUniqueViolation(err) {
			return domain.User{}, errs.Conflict("EMAIL_TAKEN", "Email already registered")
		}
		return domain.User{}, errs.Internal("DB_CREATE_USER", "Failed to create user", err)
	}
	return out, nil
}

func (r *PostgresUserRepo) GetByEmail(ctx context.Context, email string) (domain.User, error) {
	var out domain.User
	err := postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		SELECT id, email, username, password_hash, name, role, avatar_url, totp_enabled, created_at, updated_at
		FROM users WHERE email = $1 LIMIT 1
	`, email).Scan(
		&out.ID, &out.Email, &out.Username, &out.PasswordHash, &out.Name,
		&out.Role, &out.AvatarURL, &out.TotpEnabled, &out.CreatedAt, &out.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "User not found")
	}
	if err != nil {
		return domain.User{}, errs.Internal("DB_GET_USER", "Failed to query user by email", err)
	}
	return out, nil
}

func (r *PostgresUserRepo) GetByID(ctx context.Context, id uuid.UUID) (domain.User, error) {
	var out domain.User
	err := postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		SELECT id, email, username, password_hash, name, role, avatar_url, totp_enabled, created_at, updated_at
		FROM users WHERE id = $1 LIMIT 1
	`, id).Scan(
		&out.ID, &out.Email, &out.Username, &out.PasswordHash, &out.Name,
		&out.Role, &out.AvatarURL, &out.TotpEnabled, &out.CreatedAt, &out.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "User not found")
	}
	if err != nil {
		return domain.User{}, errs.Internal("DB_GET_USER", "Failed to query user by ID", err)
	}
	return out, nil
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
