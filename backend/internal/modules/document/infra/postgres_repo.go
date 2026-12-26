package infra

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/infra/sqlcgen"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

func intPtrToInt32Ptr(v *int) *int32 {
	if v == nil {
		return nil
	}
	out := int32(*v) //nolint:gosec // ATS score is validated to 0-100 before it reaches the repo
	return &out
}

func int32PtrToIntPtr(v *int32) *int {
	if v == nil {
		return nil
	}
	out := int(*v)
	return &out
}

func toDomainDocument(row sqlcgen.Document) domain.Document {
	designConfig := row.DesignConfig
	if len(designConfig) == 0 {
		designConfig = json.RawMessage(`{}`)
	}
	content := row.Content
	if len(content) == 0 {
		content = json.RawMessage(`{}`)
	}
	return domain.Document{
		ID:                row.ID,
		UserID:            row.UserID,
		DocType:           domain.DocType(row.DocType),
		LinkedResumeID:    row.LinkedResumeID,
		Title:             row.Title,
		Slug:              row.Slug,
		TemplateID:        row.TemplateID,
		Status:            domain.DocumentStatus(row.Status),
		AtsScore:          int32PtrToIntPtr(row.AtsScore),
		DesignConfig:      designConfig,
		Content:           content,
		IsPublic:          row.IsPublic,
		SharePasswordHash: row.SharePasswordHash,
		ViewCount:         int(row.ViewCount),
		DownloadCount:     int(row.DownloadCount),
		DeletedAt:         row.DeletedAt,
		CreatedAt:         row.CreatedAt,
		UpdatedAt:         row.UpdatedAt,
	}
}

// toDomainSummary maps a summary row; Content and DesignConfig stay nil on purpose.
func toDomainSummary(row sqlcgen.Document) domain.Document {
	doc := toDomainDocument(row)
	doc.Content = nil
	doc.DesignConfig = nil
	return doc
}

func toDomainVersion(row sqlcgen.DocumentVersion) domain.DocumentVersion {
	return domain.DocumentVersion{
		ID:           row.ID,
		DocumentID:   row.DocumentID,
		Label:        row.Label,
		TemplateID:   row.TemplateID,
		DesignConfig: row.DesignConfig,
		Content:      row.Content,
		CreatedAt:    row.CreatedAt,
	}
}

func mapDocumentError(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return errs.NotFound("NOT_FOUND", "Document not found")
	}
	if postgres.IsUniqueViolation(err) {
		return errs.Conflict("SLUG_TAKEN", "A document with this slug already exists")
	}
	if postgres.IsForeignKeyViolation(err, "documents_user_id_fkey") {
		return errs.Unauthorized("SESSION_INVALID", "Your session is no longer valid. Please sign in again.")
	}
	return errs.Internal("DB_DOCUMENT_ERROR", "Database operation failed", err)
}

type PostgresDocumentRepo struct {
	pool *pgxpool.Pool
}

var _ domain.DocumentRepository = (*PostgresDocumentRepo)(nil)

func NewPostgresDocumentRepo(pool *pgxpool.Pool) *PostgresDocumentRepo {
	return &PostgresDocumentRepo{pool: pool}
}

func (r *PostgresDocumentRepo) ListByUser(ctx context.Context, userID uuid.UUID, trashed bool) ([]domain.Document, error) {
	q := sqlcgen.New(postgres.Executor(ctx, r.pool))
	var (
		rows []sqlcgen.Document
		err  error
	)
	if trashed {
		rows, err = q.ListTrashedDocumentsByUser(ctx, userID)
	} else {
		rows, err = q.ListActiveDocumentsByUser(ctx, userID)
	}
	if err != nil {
		return nil, errs.Internal("DB_LIST_DOCUMENTS", "Failed to list documents", err)
	}
	out := make([]domain.Document, 0, len(rows))
	for _, row := range rows {
		out = append(out, toDomainDocument(row))
	}
	return out, nil
}

func (r *PostgresDocumentRepo) ListSummariesByUser(ctx context.Context, userID uuid.UUID, trashed bool) ([]domain.Document, error) {
	q := sqlcgen.New(postgres.Executor(ctx, r.pool))
	out := make([]domain.Document, 0)
	if trashed {
		rows, err := q.ListTrashedDocumentSummariesByUser(ctx, userID)
		if err != nil {
			return nil, errs.Internal("DB_LIST_DOCUMENTS", "Failed to list documents", err)
		}
		for _, row := range rows {
			out = append(out, toDomainSummary(sqlcgen.Document{
				ID: row.ID, UserID: row.UserID, DocType: row.DocType, LinkedResumeID: row.LinkedResumeID,
				Title: row.Title, Slug: row.Slug, TemplateID: row.TemplateID, Status: row.Status, AtsScore: row.AtsScore,
				IsPublic: row.IsPublic, SharePasswordHash: row.SharePasswordHash, ViewCount: row.ViewCount,
				DownloadCount: row.DownloadCount, DeletedAt: row.DeletedAt, CreatedAt: row.CreatedAt, UpdatedAt: row.UpdatedAt,
			}))
		}
		return out, nil
	}
	rows, err := q.ListActiveDocumentSummariesByUser(ctx, userID)
	if err != nil {
		return nil, errs.Internal("DB_LIST_DOCUMENTS", "Failed to list documents", err)
	}
	for _, row := range rows {
		out = append(out, toDomainSummary(sqlcgen.Document{
			ID: row.ID, UserID: row.UserID, DocType: row.DocType, LinkedResumeID: row.LinkedResumeID,
			Title: row.Title, Slug: row.Slug, TemplateID: row.TemplateID, Status: row.Status, AtsScore: row.AtsScore,
			IsPublic: row.IsPublic, SharePasswordHash: row.SharePasswordHash, ViewCount: row.ViewCount,
			DownloadCount: row.DownloadCount, DeletedAt: row.DeletedAt, CreatedAt: row.CreatedAt, UpdatedAt: row.UpdatedAt,
		}))
	}
	return out, nil
}

func (r *PostgresDocumentRepo) CountActiveByUser(ctx context.Context, userID uuid.UUID) (int, error) {
	count, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).CountActiveDocumentsByUser(ctx, userID)
	if err != nil {
		return 0, errs.Internal("DB_COUNT_DOCUMENTS", "Failed to count documents", err)
	}
	return int(count), nil
}

func (r *PostgresDocumentRepo) CountByUser(ctx context.Context, userID uuid.UUID) (active, stored int, err error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).CountDocumentsByUser(ctx, userID)
	if err != nil {
		return 0, 0, errs.Internal("DB_COUNT_DOCUMENTS", "Failed to count documents", err)
	}
	return int(row.Active), int(row.Stored), nil
}

func (r *PostgresDocumentRepo) GetLatestActiveResume(ctx context.Context, userID uuid.UUID) (domain.Document, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).GetLatestActiveResume(ctx, userID)
	if err != nil {
		return domain.Document{}, mapDocumentError(err)
	}
	return toDomainDocument(row), nil
}

func (r *PostgresDocumentRepo) GetByID(ctx context.Context, userID, docID uuid.UUID) (domain.Document, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).GetDocumentByID(ctx, sqlcgen.GetDocumentByIDParams{
		ID:     docID,
		UserID: userID,
	})
	if err != nil {
		return domain.Document{}, mapDocumentError(err)
	}
	return toDomainDocument(row), nil
}

func (r *PostgresDocumentRepo) GetByIDForUpdate(ctx context.Context, userID, docID uuid.UUID) (domain.Document, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).GetDocumentByIDForUpdate(ctx, sqlcgen.GetDocumentByIDForUpdateParams{
		ID:     docID,
		UserID: userID,
	})
	if err != nil {
		return domain.Document{}, mapDocumentError(err)
	}
	return toDomainDocument(row), nil
}

func (r *PostgresDocumentRepo) Create(ctx context.Context, d domain.Document) (domain.Document, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).CreateDocument(ctx, sqlcgen.CreateDocumentParams{
		UserID:         d.UserID,
		DocType:        string(d.DocType),
		LinkedResumeID: d.LinkedResumeID,
		Title:          d.Title,
		Slug:           d.Slug,
		TemplateID:     d.TemplateID,
		Status:         string(d.Status),
		AtsScore:       intPtrToInt32Ptr(d.AtsScore),
		DesignConfig:   d.DesignConfig,
		Content:        d.Content,
		IsPublic:       d.IsPublic,
	})
	if err != nil {
		return domain.Document{}, mapDocumentError(err)
	}
	return toDomainDocument(row), nil
}

func (r *PostgresDocumentRepo) Save(ctx context.Context, d domain.Document) (domain.Document, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).SaveDocument(ctx, sqlcgen.SaveDocumentParams{
		ID:                d.ID,
		UserID:            d.UserID,
		Title:             d.Title,
		Slug:              d.Slug,
		TemplateID:        d.TemplateID,
		Status:            string(d.Status),
		AtsScore:          intPtrToInt32Ptr(d.AtsScore),
		DesignConfig:      d.DesignConfig,
		Content:           d.Content,
		IsPublic:          d.IsPublic,
		SharePasswordHash: d.SharePasswordHash,
	})
	if err != nil {
		return domain.Document{}, mapDocumentError(err)
	}
	return toDomainDocument(row), nil
}

func (r *PostgresDocumentRepo) SoftDelete(ctx context.Context, userID, docID uuid.UUID) error {
	rows, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).SoftDeleteDocument(ctx, sqlcgen.SoftDeleteDocumentParams{
		ID:     docID,
		UserID: userID,
	})
	if err != nil {
		return errs.Internal("DB_DELETE_DOCUMENT", "Failed to move document to trash", err)
	}
	if rows == 0 {
		return errs.NotFound("NOT_FOUND", "Document not found")
	}
	return nil
}

// DeleteTrashedBefore removes for good what every user moved to the trash before
// the given time, with its versions. Applications and letters that named it stay.
func (r *PostgresDocumentRepo) DeleteTrashedBefore(ctx context.Context, before time.Time) (int64, error) {
	n, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).DeleteDocumentsTrashedBefore(ctx, &before)
	if err != nil {
		return 0, errs.Internal("DB_EMPTY_TRASH", "Failed to delete old documents from the trash", err)
	}
	return n, nil
}

func (r *PostgresDocumentRepo) Restore(ctx context.Context, userID, docID uuid.UUID) (domain.Document, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).RestoreDocument(ctx, sqlcgen.RestoreDocumentParams{
		ID:     docID,
		UserID: userID,
	})
	if err != nil {
		return domain.Document{}, mapDocumentError(err)
	}
	return toDomainDocument(row), nil
}

func (r *PostgresDocumentRepo) TransferOwnership(ctx context.Context, fromUserID, toUserID uuid.UUID) error {
	q := sqlcgen.New(postgres.Executor(ctx, r.pool))
	pending, err := q.ListDocumentsForOwnershipTransfer(ctx, fromUserID)
	if err != nil {
		return errs.Internal("DB_TRANSFER_DOCS", "Failed to read guest documents for transfer", err)
	}

	for _, item := range pending {
		targetSlug := item.Slug
		exists, err := q.DocumentSlugExistsForUser(ctx, sqlcgen.DocumentSlugExistsForUserParams{
			UserID: toUserID,
			Slug:   targetSlug,
		})
		if err != nil {
			return errs.Internal("DB_TRANSFER_DOCS", "Failed checking slug collision", err)
		}
		if exists {
			targetSlug = domain.GenerateSlug(item.Title)
		}
		if err := q.UpdateDocumentOwnerAndSlug(ctx, sqlcgen.UpdateDocumentOwnerAndSlugParams{
			ID:     item.ID,
			UserID: toUserID,
			Slug:   targetSlug,
		}); err != nil {
			return errs.Internal("DB_TRANSFER_DOCS", "Failed transferring document ownership", err)
		}
	}
	return nil
}

func (r *PostgresDocumentRepo) GetPublicBySlug(ctx context.Context, username, slug string) (domain.Document, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).GetPublicDocumentBySlug(ctx, sqlcgen.GetPublicDocumentBySlugParams{
		Username: username,
		Slug:     slug,
	})
	if err != nil {
		return domain.Document{}, mapDocumentError(err)
	}
	doc := toDomainDocument(row)
	doc.OwnerUsername = username
	return doc, nil
}

func (r *PostgresDocumentRepo) CurrentUsernameForPublicDocument(ctx context.Context, formerUsername, slug string) (string, error) {
	current, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).GetCurrentUsernameForPublicDocument(ctx, sqlcgen.GetCurrentUsernameForPublicDocumentParams{
		FormerUsername: formerUsername,
		Slug:           slug,
	})
	if err != nil {
		return "", mapDocumentError(err)
	}
	return current, nil
}

func (r *PostgresDocumentRepo) IncrementViewCount(ctx context.Context, docID uuid.UUID) error {
	return sqlcgen.New(postgres.Executor(ctx, r.pool)).IncrementDocumentViewCount(ctx, docID)
}

// ── Version Repository ──────────────────────────────────────────────────────

type PostgresVersionRepo struct {
	pool *pgxpool.Pool
}

var _ domain.VersionRepository = (*PostgresVersionRepo)(nil)

func NewPostgresVersionRepo(pool *pgxpool.Pool) *PostgresVersionRepo {
	return &PostgresVersionRepo{pool: pool}
}

func (r *PostgresVersionRepo) Create(ctx context.Context, v domain.DocumentVersion) (domain.DocumentVersion, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).CreateDocumentVersion(ctx, sqlcgen.CreateDocumentVersionParams{
		DocumentID:   v.DocumentID,
		Label:        v.Label,
		TemplateID:   v.TemplateID,
		DesignConfig: v.DesignConfig,
		Content:      v.Content,
	})
	if err != nil {
		return domain.DocumentVersion{}, errs.Internal("DB_CREATE_VERSION", "Failed to save document version", err)
	}
	return toDomainVersion(row), nil
}

func (r *PostgresVersionRepo) Prune(ctx context.Context, docID uuid.UUID, keep int) (int64, error) {
	removed, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).PruneDocumentVersions(ctx, sqlcgen.PruneDocumentVersionsParams{
		DocumentID: docID,
		Keep:       int32(keep), //nolint:gosec // keep is the small constant version retention limit
	})
	if err != nil {
		return 0, errs.Internal("DB_PRUNE_VERSIONS", "Failed to prune document versions", err)
	}
	return removed, nil
}

func (r *PostgresVersionRepo) ListByDocument(ctx context.Context, docID uuid.UUID) ([]domain.DocumentVersion, error) {
	rows, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).ListDocumentVersions(ctx, docID)
	if err != nil {
		return nil, errs.Internal("DB_LIST_VERSIONS", "Failed to list versions", err)
	}
	out := make([]domain.DocumentVersion, 0, len(rows))
	for _, row := range rows {
		out = append(out, domain.DocumentVersion{
			ID: row.ID, DocumentID: row.DocumentID, Label: row.Label, TemplateID: row.TemplateID, CreatedAt: row.CreatedAt,
		})
	}
	return out, nil
}

func (r *PostgresVersionRepo) GetByID(ctx context.Context, docID, versionID uuid.UUID) (domain.DocumentVersion, error) {
	row, err := sqlcgen.New(postgres.Executor(ctx, r.pool)).GetDocumentVersionByID(ctx, sqlcgen.GetDocumentVersionByIDParams{
		ID:         versionID,
		DocumentID: docID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.DocumentVersion{}, errs.NotFound("NOT_FOUND", "Version not found")
	}
	if err != nil {
		return domain.DocumentVersion{}, errs.Internal("DB_GET_VERSION", "Failed to fetch version", err)
	}
	return toDomainVersion(row), nil
}
