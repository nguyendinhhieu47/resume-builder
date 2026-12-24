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

type PostgresChallengeRepo struct {
	pool *pgxpool.Pool
}

var _ domain.ChallengeRepository = (*PostgresChallengeRepo)(nil)

func NewPostgresChallengeRepo(pool *pgxpool.Pool) *PostgresChallengeRepo {
	return &PostgresChallengeRepo{pool: pool}
}

func toDomainChallenge(row sqlcgen.EmailChallenge) domain.Challenge {
	return domain.Challenge{
		UserID:     row.UserID,
		Purpose:    domain.ChallengePurpose(row.Purpose),
		ID:         row.ChallengeID,
		Email:      row.Email,
		CodeHash:   row.CodeHash,
		Attempts:   int(row.Attempts),
		SentAt:     row.SentAt,
		ExpiresAt:  row.ExpiresAt,
		ConsumedAt: row.ConsumedAt,
	}
}

func challengeNotFound() error {
	return errs.NotFound("CHALLENGE_NOT_FOUND", "No code for this request")
}

func (r *PostgresChallengeRepo) Start(ctx context.Context, c domain.Challenge, cooldownBefore time.Time) (domain.Challenge, bool, error) {
	n, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).StartEmailChallenge(ctx, sqlcgen.StartEmailChallengeParams{
		UserID:         c.UserID,
		Purpose:        string(c.Purpose),
		ChallengeID:    c.ID,
		Email:          c.Email,
		CodeHash:       c.CodeHash,
		SentAt:         c.SentAt,
		ExpiresAt:      c.ExpiresAt,
		CooldownBefore: cooldownBefore,
	})
	if err != nil {
		return domain.Challenge{}, false, errs.Internal("DB_START_CHALLENGE", "Failed to store the code", err)
	}
	if n == 1 {
		return domain.Challenge{}, true, nil
	}
	prev, err := r.Get(ctx, c.UserID, c.Purpose)
	// Gone again (its send failed): still refused, with nothing to report.
	if err != nil && !errs.IsKind(err, errs.KindNotFound) {
		return domain.Challenge{}, false, err
	}
	return prev, false, nil
}

func (r *PostgresChallengeRepo) Get(ctx context.Context, userID uuid.UUID, p domain.ChallengePurpose) (domain.Challenge, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).GetEmailChallenge(ctx, sqlcgen.GetEmailChallengeParams{
		UserID:  userID,
		Purpose: string(p),
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Challenge{}, challengeNotFound()
	}
	if err != nil {
		return domain.Challenge{}, errs.Internal("DB_GET_CHALLENGE", "Failed to read the code", err)
	}
	return toDomainChallenge(row), nil
}

func (r *PostgresChallengeRepo) SpendAttempt(ctx context.Context, userID uuid.UUID, p domain.ChallengePurpose, now time.Time) (domain.Challenge, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).SpendEmailChallengeAttempt(ctx, sqlcgen.SpendEmailChallengeAttemptParams{
		UserID:      userID,
		Purpose:     string(p),
		Now:         now,
		MaxAttempts: domain.MaxCodeAttempts,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Challenge{}, challengeNotFound()
	}
	if err != nil {
		return domain.Challenge{}, errs.Internal("DB_SPEND_ATTEMPT", "Failed to check the code", err)
	}
	return toDomainChallenge(row), nil
}

func (r *PostgresChallengeRepo) Consume(ctx context.Context, userID uuid.UUID, p domain.ChallengePurpose, id uuid.UUID, now time.Time) (bool, error) {
	n, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).ConsumeEmailChallenge(ctx, sqlcgen.ConsumeEmailChallengeParams{
		UserID:      userID,
		Purpose:     string(p),
		ChallengeID: id,
		Now:         now,
	})
	if err != nil {
		return false, errs.Internal("DB_CONSUME_CHALLENGE", "Failed to use the code", err)
	}
	return n == 1, nil
}

func (r *PostgresChallengeRepo) Delete(ctx context.Context, userID uuid.UUID, p domain.ChallengePurpose, id uuid.UUID) error {
	err := sqlcgen.New(postgres.Executor(ctx, r.pool)).DeleteEmailChallenge(ctx, sqlcgen.DeleteEmailChallengeParams{
		UserID:      userID,
		Purpose:     string(p),
		ChallengeID: id,
	})
	if err != nil {
		return errs.Internal("DB_DELETE_CHALLENGE", "Failed to delete the code", err)
	}
	return nil
}

func (r *PostgresChallengeRepo) DeletePurpose(ctx context.Context, userID uuid.UUID, p domain.ChallengePurpose) error {
	err := sqlcgen.New(postgres.Executor(ctx, r.pool)).DeleteEmailChallengeByPurpose(ctx, sqlcgen.DeleteEmailChallengeByPurposeParams{
		UserID:  userID,
		Purpose: string(p),
	})
	if err != nil {
		return errs.Internal("DB_DELETE_CHALLENGE", "Failed to delete the code", err)
	}
	return nil
}

func (r *PostgresChallengeRepo) DeleteExpired(ctx context.Context, before time.Time) (int64, error) {
	n, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).DeleteExpiredEmailChallenges(ctx, before)
	if err != nil {
		return 0, errs.Internal("DB_DELETE_EXPIRED_CHALLENGES", "Failed to delete expired codes", err)
	}
	return n, nil
}
