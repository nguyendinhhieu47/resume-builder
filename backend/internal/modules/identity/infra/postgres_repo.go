package infra

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/identity/infra/sqlcgen"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func toDomainUser(row sqlcgen.User) domain.User {
	out := domain.User{
		ID:                 row.ID,
		EmailVerifiedAt:    row.EmailVerifiedAt,
		SessionsValidAfter: row.SessionsValidAfter,
		Username:           row.Username,
		Name:               row.Name,
		Role:               row.Role,
		IsAnonymous:        row.IsAnonymous,
		AvatarURL:          row.AvatarUrl,
		TotpEnabled:        row.TotpEnabled,
		LastSeenAt:         row.LastSeenAt,
		UpgradedAt:         row.UpgradedAt,
		CreatedAt:          row.CreatedAt,
		UpdatedAt:          row.UpdatedAt,
	}
	if row.Email != nil {
		out.Email = *row.Email
	}
	if row.PasswordHash != nil {
		out.PasswordHash = *row.PasswordHash
	}
	return out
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
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).CreateUser(ctx, sqlcgen.CreateUserParams{
		Email:        nullIfEmpty(u.Email),
		Username:     u.Username,
		PasswordHash: nullIfEmpty(u.PasswordHash),
		Name:         u.Name,
		Role:         role,
		IsAnonymous:  u.IsAnonymous,
	})
	if err != nil {
		if postgres.IsUniqueViolation(err) {
			return domain.User{}, errs.Conflict("EMAIL_TAKEN", "Email already registered")
		}
		return domain.User{}, errs.Internal("DB_CREATE_USER", "Failed to create user", err)
	}
	return toDomainUser(row), nil
}

func (r *PostgresUserRepo) GetByEmail(ctx context.Context, email string) (domain.User, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).GetUserByEmail(ctx, &email)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "User not found")
	}
	if err != nil {
		return domain.User{}, errs.Internal("DB_GET_USER", "Failed to query user by email", err)
	}
	return toDomainUser(row), nil
}

func (r *PostgresUserRepo) GetByID(ctx context.Context, id uuid.UUID) (domain.User, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).GetUserByID(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "User not found")
	}
	if err != nil {
		return domain.User{}, errs.Internal("DB_GET_USER", "Failed to query user by ID", err)
	}
	return toDomainUser(row), nil
}

func (r *PostgresUserRepo) GetByIDForUpdate(ctx context.Context, id uuid.UUID) (domain.User, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).GetUserByIDForUpdate(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "User not found")
	}
	if err != nil {
		return domain.User{}, errs.Internal("DB_GET_USER", "Failed to lock user by ID", err)
	}
	return toDomainUser(row), nil
}

func (r *PostgresUserRepo) Upgrade(ctx context.Context, u domain.User) (domain.User, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).UpgradeUser(ctx, sqlcgen.UpgradeUserParams{
		ID:           u.ID,
		Email:        &u.Email,
		Username:     u.Username,
		PasswordHash: &u.PasswordHash,
		Name:         u.Name,
		Role:         u.Role,
		UpgradedAt:   u.UpgradedAt,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "User not found")
	}
	if err != nil {
		if postgres.IsUniqueViolation(err) {
			return domain.User{}, errs.Conflict("EMAIL_TAKEN", "Email already registered")
		}
		return domain.User{}, errs.Internal("DB_UPGRADE_USER", "Failed to upgrade guest account", err)
	}
	return toDomainUser(row), nil
}

func (r *PostgresUserRepo) DeleteByID(ctx context.Context, id uuid.UUID) error {
	err := sqlcgen.New(postgres.Executor(ctx, r.pool)).DeleteUserByID(ctx, id)
	if err != nil {
		return errs.Internal("DB_DELETE_USER", "Failed to delete user", err)
	}
	return nil
}

func (r *PostgresUserRepo) Touch(ctx context.Context, id uuid.UUID) error {
	err := sqlcgen.New(postgres.Executor(ctx, r.pool)).TouchUserLastSeen(ctx, id)
	if err != nil {
		return errs.Internal("DB_TOUCH_USER", "Failed to update user activity", err)
	}
	return nil
}

func (r *PostgresUserRepo) InvalidateSessions(ctx context.Context, userID uuid.UUID) (time.Time, error) {
	cutoff, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).InvalidateUserSessions(ctx, userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return time.Time{}, errs.NotFound("USER_NOT_FOUND", "User not found")
	}
	if err != nil {
		return time.Time{}, errs.Internal("DB_INVALIDATE_SESSIONS", "Failed to end user sessions", err)
	}
	// clock_timestamp() was just written, so the column cannot be NULL.
	return *cutoff, nil
}

func (r *PostgresUserRepo) DeleteAnonymousInactive(ctx context.Context, before time.Time) (int64, error) {
	var total int64
	for {
		n, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).DeleteAnonymousInactiveUsers(ctx, sqlcgen.DeleteAnonymousInactiveUsersParams{
			LastSeenAt: before,
			Batch:      guestCleanupBatch,
		})
		if err != nil {
			return total, errs.Internal("DB_CLEANUP_GUESTS", "Failed to delete inactive guest accounts", err)
		}
		total += n
		if n == 0 {
			return total, nil
		}
	}
}

// guestCleanupBatch is small enough for one statement to finish well within a
// maintenance run, so that a large backlog shrinks instead of rolling back.
const guestCleanupBatch = 200

func (r *PostgresUserRepo) MarkEmailVerified(ctx context.Context, userID uuid.UUID, email string, at time.Time) (bool, error) {
	n, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).MarkUserEmailVerified(ctx, sqlcgen.MarkUserEmailVerifiedParams{
		ID:    userID,
		Email: email,
		At:    at,
	})
	if err != nil {
		return false, errs.Internal("DB_VERIFY_EMAIL", "Failed to confirm the email address", err)
	}
	return n == 1, nil
}

func (r *PostgresUserRepo) ResetPassword(ctx context.Context, userID uuid.UUID, email, passwordHash string, at time.Time) (bool, error) {
	n, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).ResetUserPassword(ctx, sqlcgen.ResetUserPasswordParams{
		ID:           userID,
		Email:        email,
		PasswordHash: passwordHash,
		At:           at,
	})
	if err != nil {
		return false, errs.Internal("DB_RESET_PASSWORD", "Failed to reset the password", err)
	}
	return n == 1, nil
}

func (r *PostgresUserRepo) UpdateProfile(ctx context.Context, userID uuid.UUID, name, username string) (domain.User, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).UpdateUserProfile(ctx, sqlcgen.UpdateUserProfileParams{
		ID:       userID,
		Name:     name,
		Username: username,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, errs.NotFound("USER_NOT_FOUND", "User not found")
	}
	if err != nil {
		if postgres.IsUniqueViolation(err) {
			return domain.User{}, errs.Conflict("USERNAME_TAKEN", "This username is taken")
		}
		return domain.User{}, errs.Internal("DB_UPDATE_PROFILE", "Failed to update the profile", err)
	}
	return toDomainUser(row), nil
}

func (r *PostgresUserRepo) ChangeEmail(ctx context.Context, userID uuid.UUID, email string, at time.Time) error {
	n, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).ChangeUserEmail(ctx, sqlcgen.ChangeUserEmailParams{
		ID:    userID,
		Email: email,
		At:    at,
	})
	if postgres.IsUniqueViolation(err) {
		return errs.Conflict("EMAIL_TAKEN", "Email already registered")
	}
	if err != nil {
		return errs.Internal("DB_CHANGE_EMAIL", "Failed to change the email address", err)
	}
	if n != 1 {
		return errs.NotFound("USER_NOT_FOUND", "User not found")
	}
	return nil
}

func (r *PostgresUserRepo) ChangePassword(ctx context.Context, userID uuid.UUID, passwordHash string) error {
	n, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).ChangeUserPassword(ctx, sqlcgen.ChangeUserPasswordParams{
		ID:           userID,
		PasswordHash: passwordHash,
	})
	if err != nil {
		return errs.Internal("DB_CHANGE_PASSWORD", "Failed to change the password", err)
	}
	if n != 1 {
		return errs.NotFound("USER_NOT_FOUND", "User not found")
	}
	return nil
}

type PostgresRefreshTokenRepo struct {
	pool *pgxpool.Pool
}

var _ domain.RefreshTokenRepository = (*PostgresRefreshTokenRepo)(nil)

func NewPostgresRefreshTokenRepo(pool *pgxpool.Pool) *PostgresRefreshTokenRepo {
	return &PostgresRefreshTokenRepo{pool: pool}
}

func (r *PostgresRefreshTokenRepo) Save(ctx context.Context, userID, familyID uuid.UUID, tokenHash string, expiresAt time.Time) error {
	err := sqlcgen.New(postgres.Executor(ctx, r.pool)).SaveRefreshToken(ctx, sqlcgen.SaveRefreshTokenParams{
		UserID:    userID,
		FamilyID:  familyID,
		TokenHash: tokenHash,
		ExpiresAt: expiresAt,
	})
	if err != nil {
		return errs.Internal("DB_SAVE_REFRESH_TOKEN", "Failed to persist refresh token", err)
	}
	return nil
}

func (r *PostgresRefreshTokenRepo) SaveCreatedAt(ctx context.Context, userID, familyID uuid.UUID, tokenHash string, expiresAt, createdAt time.Time) error {
	err := sqlcgen.New(postgres.Executor(ctx, r.pool)).SaveRefreshTokenCreatedAt(ctx, sqlcgen.SaveRefreshTokenCreatedAtParams{
		UserID:    userID,
		FamilyID:  familyID,
		TokenHash: tokenHash,
		ExpiresAt: expiresAt,
		CreatedAt: createdAt,
	})
	if err != nil {
		return errs.Internal("DB_SAVE_REFRESH_TOKEN", "Failed to persist refresh token", err)
	}
	return nil
}

func (r *PostgresRefreshTokenRepo) Consume(ctx context.Context, tokenHash string, now time.Time) (domain.ConsumedRefreshToken, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).ConsumeRefreshToken(ctx, sqlcgen.ConsumeRefreshTokenParams{
		TokenHash: tokenHash,
		Now:       now,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ConsumedRefreshToken{}, errs.NotFound("INVALID_TOKEN", "Refresh token expired or invalid")
	}
	if err != nil {
		return domain.ConsumedRefreshToken{}, errs.Internal("DB_CONSUME_REFRESH_TOKEN", "Failed to consume refresh token", err)
	}
	return domain.ConsumedRefreshToken{
		UserID:               row.UserID,
		FamilyID:             row.FamilyID,
		PreviouslyConsumedAt: row.PreviouslyConsumedAt,
		CreatedAt:            row.CreatedAt,
	}, nil
}

func (r *PostgresRefreshTokenRepo) DeleteExpired(ctx context.Context, now time.Time) (int64, error) {
	n, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).DeleteExpiredRefreshTokens(ctx, now)
	if err != nil {
		return 0, errs.Internal("DB_DELETE_EXPIRED_REFRESH_TOKENS", "Failed to delete expired refresh tokens", err)
	}
	return n, nil
}

func (r *PostgresRefreshTokenRepo) RevokeAllByToken(ctx context.Context, tokenHash string) (bool, error) {
	n, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).RevokeAllRefreshTokensByToken(ctx, tokenHash)
	if err != nil {
		return false, errs.Internal("DB_REVOKE_REFRESH_TOKENS", "Failed to revoke user refresh tokens", err)
	}
	return n > 0, nil
}

func (r *PostgresRefreshTokenRepo) RevokeAllByUser(ctx context.Context, userID uuid.UUID) error {
	err := sqlcgen.New(postgres.Executor(ctx, r.pool)).RevokeAllRefreshTokensByUser(ctx, userID)
	if err != nil {
		return errs.Internal("DB_REVOKE_REFRESH_TOKENS", "Failed to revoke user refresh tokens", err)
	}
	return nil
}
