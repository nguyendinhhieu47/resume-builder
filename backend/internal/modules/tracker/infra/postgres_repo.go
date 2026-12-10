package infra

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/tracker/infra/sqlcgen"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func toDomainApplication(row sqlcgen.JobApplication) domain.JobApplication {
	contacts := row.Contacts
	if len(contacts) == 0 {
		contacts = json.RawMessage(`[]`)
	}
	return domain.JobApplication{
		ID:             row.ID,
		UserID:         row.UserID,
		ResumeID:       row.ResumeID,
		CoverLetterID:  row.CoverLetterID,
		Company:        row.Company,
		Position:       row.Position,
		Status:         domain.ApplicationStatus(row.Status),
		JobURL:         row.JobUrl,
		JobDescription: row.JobDescription,
		SalaryRange:    row.SalaryRange,
		Contacts:       contacts,
		Notes:          row.Notes,
		AppliedAt:      row.AppliedAt,
		FollowUpAt:     row.FollowUpAt,
		CreatedAt:      row.CreatedAt,
		UpdatedAt:      row.UpdatedAt,
	}
}

func mapApplicationError(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return errs.NotFound("NOT_FOUND", "Application not found")
	}
	if postgres.IsForeignKeyViolation(err, "job_applications_user_id_fkey") {
		return errs.Unauthorized("SESSION_INVALID", "Your session is no longer valid. Please sign in again.")
	}
	return errs.Internal("DB_APPLICATION_ERROR", "Database operation failed", err)
}

type PostgresApplicationRepo struct {
	pool *pgxpool.Pool
}

var _ domain.ApplicationRepository = (*PostgresApplicationRepo)(nil)

func NewPostgresApplicationRepo(pool *pgxpool.Pool) *PostgresApplicationRepo {
	return &PostgresApplicationRepo{pool: pool}
}

func (r *PostgresApplicationRepo) ListByUser(ctx context.Context, userID uuid.UUID) ([]domain.JobApplication, error) {
	rows, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).ListApplicationsByUser(ctx, userID)
	if err != nil {
		return nil, errs.Internal("DB_LIST_APPLICATIONS", "Failed to list applications", err)
	}
	out := make([]domain.JobApplication, 0, len(rows))
	for _, row := range rows {
		out = append(out, toDomainApplication(row))
	}
	return out, nil
}

func (r *PostgresApplicationRepo) CountByUser(ctx context.Context, userID uuid.UUID) (int, error) {
	count, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).CountApplicationsByUser(ctx, userID)
	if err != nil {
		return 0, errs.Internal("DB_COUNT_APPLICATIONS", "Failed to count applications", err)
	}
	return int(count), nil
}

func (r *PostgresApplicationRepo) TransferOwnership(ctx context.Context, fromUserID, toUserID uuid.UUID) error {
	err := sqlcgen.New(postgres.Executor(ctx, r.pool)).TransferApplicationsOwnership(ctx, sqlcgen.TransferApplicationsOwnershipParams{
		UserID:   fromUserID,
		UserID_2: toUserID,
	})
	if err != nil {
		return errs.Internal("DB_TRANSFER_APPLICATIONS", "Failed to transfer job applications", err)
	}
	return nil
}

func (r *PostgresApplicationRepo) GetByIDForUpdate(ctx context.Context, userID, appID uuid.UUID) (domain.JobApplication, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).GetApplicationByIDForUpdate(ctx, sqlcgen.GetApplicationByIDForUpdateParams{
		ID:     appID,
		UserID: userID,
	})
	if err != nil {
		return domain.JobApplication{}, mapApplicationError(err)
	}
	return toDomainApplication(row), nil
}

func (r *PostgresApplicationRepo) Create(ctx context.Context, a domain.JobApplication) (domain.JobApplication, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).CreateApplication(ctx, sqlcgen.CreateApplicationParams{
		UserID:         a.UserID,
		ResumeID:       a.ResumeID,
		CoverLetterID:  a.CoverLetterID,
		Company:        a.Company,
		Position:       a.Position,
		Status:         string(a.Status),
		JobUrl:         a.JobURL,
		JobDescription: a.JobDescription,
		SalaryRange:    a.SalaryRange,
		Contacts:       a.Contacts,
		Notes:          a.Notes,
		AppliedAt:      a.AppliedAt,
		FollowUpAt:     a.FollowUpAt,
	})
	if err != nil {
		return domain.JobApplication{}, mapApplicationError(err)
	}
	return toDomainApplication(row), nil
}

func (r *PostgresApplicationRepo) Save(ctx context.Context, a domain.JobApplication) (domain.JobApplication, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).SaveApplication(ctx, sqlcgen.SaveApplicationParams{
		ID:             a.ID,
		UserID:         a.UserID,
		ResumeID:       a.ResumeID,
		CoverLetterID:  a.CoverLetterID,
		Company:        a.Company,
		Position:       a.Position,
		Status:         string(a.Status),
		JobUrl:         a.JobURL,
		JobDescription: a.JobDescription,
		SalaryRange:    a.SalaryRange,
		Contacts:       a.Contacts,
		Notes:          a.Notes,
		AppliedAt:      a.AppliedAt,
		FollowUpAt:     a.FollowUpAt,
	})
	if err != nil {
		return domain.JobApplication{}, mapApplicationError(err)
	}
	return toDomainApplication(row), nil
}

func (r *PostgresApplicationRepo) Delete(ctx context.Context, userID, appID uuid.UUID) error {
	rows, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).DeleteApplication(ctx, sqlcgen.DeleteApplicationParams{
		ID:     appID,
		UserID: userID,
	})
	if err != nil {
		return errs.Internal("DB_DELETE_APPLICATION", "Failed to delete application", err)
	}
	if rows == 0 {
		return errs.NotFound("NOT_FOUND", "Application not found")
	}
	return nil
}
