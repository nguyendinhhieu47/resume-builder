package infra

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const appColumns = `
	id, user_id, resume_id, cover_letter_id, company, position, status,
	job_url, job_description, salary_range, contacts, notes, applied_at, follow_up_at, created_at, updated_at
`

func scanApplication(row pgx.Row) (domain.JobApplication, error) {
	var a domain.JobApplication
	var status string
	err := row.Scan(
		&a.ID, &a.UserID, &a.ResumeID, &a.CoverLetterID, &a.Company, &a.Position, &status,
		&a.JobURL, &a.JobDescription, &a.SalaryRange, &a.Contacts, &a.Notes,
		&a.AppliedAt, &a.FollowUpAt, &a.CreatedAt, &a.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.JobApplication{}, errs.NotFound("NOT_FOUND", "Application not found")
	}
	if err != nil {
		return domain.JobApplication{}, errs.Internal("DB_APPLICATION_ERROR", "Database operation failed", err)
	}
	a.Status = domain.ApplicationStatus(status)
	if len(a.Contacts) == 0 {
		a.Contacts = json.RawMessage(`[]`)
	}
	return a, nil
}

type PostgresApplicationRepo struct {
	pool *pgxpool.Pool
}

var _ domain.ApplicationRepository = (*PostgresApplicationRepo)(nil)

func NewPostgresApplicationRepo(pool *pgxpool.Pool) *PostgresApplicationRepo {
	return &PostgresApplicationRepo{pool: pool}
}

func (r *PostgresApplicationRepo) ListByUser(ctx context.Context, userID uuid.UUID) ([]domain.JobApplication, error) {
	rows, err := postgres.Executor(ctx, r.pool).Query(ctx,
		`SELECT `+appColumns+` FROM job_applications WHERE user_id = $1 ORDER BY updated_at DESC`,
		userID,
	)
	if err != nil {
		return nil, errs.Internal("DB_LIST_APPLICATIONS", "Failed to list applications", err)
	}
	defer rows.Close()

	out := make([]domain.JobApplication, 0)
	for rows.Next() {
		a, scanErr := scanApplication(rows)
		if scanErr != nil {
			return nil, scanErr
		}
		out = append(out, a)
	}
	if err := rows.Err(); err != nil {
		return nil, errs.Internal("DB_LIST_APPLICATIONS", "Failed while reading applications", err)
	}
	return out, nil
}

func (r *PostgresApplicationRepo) CountByUser(ctx context.Context, userID uuid.UUID) (int, error) {
	var count int
	err := postgres.Executor(ctx, r.pool).QueryRow(ctx,
		`SELECT COUNT(*) FROM job_applications WHERE user_id = $1`,
		userID,
	).Scan(&count)
	if err != nil {
		return 0, errs.Internal("DB_COUNT_APPLICATIONS", "Failed to count applications", err)
	}
	return count, nil
}

func (r *PostgresApplicationRepo) TransferOwnership(ctx context.Context, fromUserID, toUserID uuid.UUID) error {
	_, err := postgres.Executor(ctx, r.pool).Exec(ctx,
		`UPDATE job_applications SET user_id = $2, updated_at = NOW() WHERE user_id = $1`,
		fromUserID, toUserID,
	)
	if err != nil {
		return errs.Internal("DB_TRANSFER_APPLICATIONS", "Failed to transfer job applications", err)
	}
	return nil
}

func (r *PostgresApplicationRepo) GetByIDForUpdate(ctx context.Context, userID, appID uuid.UUID) (domain.JobApplication, error) {
	row := postgres.Executor(ctx, r.pool).QueryRow(ctx,
		`SELECT `+appColumns+` FROM job_applications WHERE id = $1 AND user_id = $2 FOR UPDATE`,
		appID, userID,
	)
	return scanApplication(row)
}

func (r *PostgresApplicationRepo) Create(ctx context.Context, a domain.JobApplication) (domain.JobApplication, error) {
	row := postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		INSERT INTO job_applications (
			user_id, resume_id, cover_letter_id, company, position, status,
			job_url, job_description, salary_range, contacts, notes, applied_at, follow_up_at
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
		RETURNING `+appColumns,
		a.UserID, a.ResumeID, a.CoverLetterID, a.Company, a.Position, string(a.Status),
		a.JobURL, a.JobDescription, a.SalaryRange, a.Contacts, a.Notes, a.AppliedAt, a.FollowUpAt,
	)
	return scanApplication(row)
}

func (r *PostgresApplicationRepo) Save(ctx context.Context, a domain.JobApplication) (domain.JobApplication, error) {
	row := postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		UPDATE job_applications
		SET resume_id = $3, cover_letter_id = $4, company = $5, position = $6, status = $7,
		    job_url = $8, job_description = $9, salary_range = $10, contacts = $11, notes = $12,
		    applied_at = $13, follow_up_at = $14, updated_at = NOW()
		WHERE id = $1 AND user_id = $2
		RETURNING `+appColumns,
		a.ID, a.UserID, a.ResumeID, a.CoverLetterID, a.Company, a.Position, string(a.Status),
		a.JobURL, a.JobDescription, a.SalaryRange, a.Contacts, a.Notes, a.AppliedAt, a.FollowUpAt,
	)
	return scanApplication(row)
}

func (r *PostgresApplicationRepo) Delete(ctx context.Context, userID, appID uuid.UUID) error {
	tag, err := postgres.Executor(ctx, r.pool).Exec(ctx,
		`DELETE FROM job_applications WHERE id = $1 AND user_id = $2`,
		appID, userID,
	)
	if err != nil {
		return errs.Internal("DB_DELETE_APPLICATION", "Failed to delete application", err)
	}
	if tag.RowsAffected() == 0 {
		return errs.NotFound("NOT_FOUND", "Application not found")
	}
	return nil
}
