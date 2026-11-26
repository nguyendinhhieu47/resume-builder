package infra

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/modules/document/domain"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/platform/postgres"
	"github.com/nguyendinhhieu47/resume-builder/backend/internal/shared/errs"
)

const docColumns = `
	id, user_id, doc_type, linked_resume_id, title, slug, template_id, status, ats_score,
	design_config, content, is_public, share_password_hash, view_count, download_count,
	deleted_at, created_at, updated_at
`

func scanDocument(row pgx.Row) (domain.Document, error) {
	var d domain.Document
	var docType, status string
	err := row.Scan(
		&d.ID, &d.UserID, &docType, &d.LinkedResumeID, &d.Title, &d.Slug, &d.TemplateID, &status, &d.AtsScore,
		&d.DesignConfig, &d.Content, &d.IsPublic, &d.SharePasswordHash, &d.ViewCount, &d.DownloadCount,
		&d.DeletedAt, &d.CreatedAt, &d.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Document{}, errs.NotFound("NOT_FOUND", "Document not found")
	}
	if err != nil {
		if postgres.IsUniqueViolation(err) {
			return domain.Document{}, errs.Conflict("SLUG_TAKEN", "A document with this slug already exists")
		}
		return domain.Document{}, errs.Internal("DB_DOCUMENT_ERROR", "Database operation failed", err)
	}
	d.DocType = domain.DocType(docType)
	d.Status = domain.DocumentStatus(status)
	if len(d.DesignConfig) == 0 {
		d.DesignConfig = json.RawMessage(`{}`)
	}
	if len(d.Content) == 0 {
		d.Content = json.RawMessage(`{}`)
	}
	return d, nil
}

type PostgresDocumentRepo struct {
	pool *pgxpool.Pool
}

var _ domain.DocumentRepository = (*PostgresDocumentRepo)(nil)

func NewPostgresDocumentRepo(pool *pgxpool.Pool) *PostgresDocumentRepo {
	return &PostgresDocumentRepo{pool: pool}
}

func (r *PostgresDocumentRepo) ListByUser(ctx context.Context, userID uuid.UUID, includeTrashed bool) ([]domain.Document, error) {
	query := fmt.Sprintf(`SELECT %s FROM documents WHERE user_id = $1 AND deleted_at IS NULL ORDER BY updated_at DESC`, docColumns)
	if includeTrashed {
		query = fmt.Sprintf(`SELECT %s FROM documents WHERE user_id = $1 AND deleted_at IS NOT NULL AND deleted_at > NOW() - INTERVAL '30 days' ORDER BY deleted_at DESC`, docColumns)
	}
	rows, err := postgres.Executor(ctx, r.pool).Query(ctx, query, userID)
	if err != nil {
		return nil, errs.Internal("DB_LIST_DOCUMENTS", "Failed to list documents", err)
	}
	defer rows.Close()

	out := make([]domain.Document, 0)
	for rows.Next() {
		d, scanErr := scanDocument(rows)
		if scanErr != nil {
			return nil, scanErr
		}
		out = append(out, d)
	}
	if err := rows.Err(); err != nil {
		return nil, errs.Internal("DB_LIST_DOCUMENTS", "Failed while reading documents", err)
	}
	return out, nil
}

func (r *PostgresDocumentRepo) CountActiveByUser(ctx context.Context, userID uuid.UUID) (int, error) {
	var count int
	err := postgres.Executor(ctx, r.pool).QueryRow(ctx,
		`SELECT COUNT(*) FROM documents WHERE user_id = $1 AND deleted_at IS NULL`,
		userID,
	).Scan(&count)
	if err != nil {
		return 0, errs.Internal("DB_COUNT_DOCUMENTS", "Failed to count documents", err)
	}
	return count, nil
}

func (r *PostgresDocumentRepo) GetLatestActiveResume(ctx context.Context, userID uuid.UUID) (domain.Document, error) {
	q := fmt.Sprintf(`SELECT %s FROM documents WHERE user_id = $1 AND doc_type = 'resume' AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 1`, docColumns)
	return scanDocument(postgres.Executor(ctx, r.pool).QueryRow(ctx, q, userID))
}

func (r *PostgresDocumentRepo) GetByID(ctx context.Context, userID, docID uuid.UUID) (domain.Document, error) {
	q := fmt.Sprintf(`SELECT %s FROM documents WHERE id = $1 AND user_id = $2 LIMIT 1`, docColumns)
	return scanDocument(postgres.Executor(ctx, r.pool).QueryRow(ctx, q, docID, userID))
}

func (r *PostgresDocumentRepo) GetByIDForUpdate(ctx context.Context, userID, docID uuid.UUID) (domain.Document, error) {
	q := fmt.Sprintf(`SELECT %s FROM documents WHERE id = $1 AND user_id = $2 FOR UPDATE`, docColumns)
	return scanDocument(postgres.Executor(ctx, r.pool).QueryRow(ctx, q, docID, userID))
}

func (r *PostgresDocumentRepo) Create(ctx context.Context, d domain.Document) (domain.Document, error) {
	q := fmt.Sprintf(`
		INSERT INTO documents (user_id, doc_type, linked_resume_id, title, slug, template_id, status, ats_score, design_config, content, is_public)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
		RETURNING %s
	`, docColumns)
	return scanDocument(postgres.Executor(ctx, r.pool).QueryRow(ctx, q,
		d.UserID, string(d.DocType), d.LinkedResumeID, d.Title, d.Slug, d.TemplateID,
		string(d.Status), d.AtsScore, d.DesignConfig, d.Content, d.IsPublic,
	))
}

func (r *PostgresDocumentRepo) Save(ctx context.Context, d domain.Document) (domain.Document, error) {
	q := fmt.Sprintf(`
		UPDATE documents
		SET title = $3, slug = $4, template_id = $5, status = $6, ats_score = $7,
		    design_config = $8, content = $9, is_public = $10, share_password_hash = $11,
		    updated_at = NOW()
		WHERE id = $1 AND user_id = $2
		RETURNING %s
	`, docColumns)
	return scanDocument(postgres.Executor(ctx, r.pool).QueryRow(ctx, q,
		d.ID, d.UserID, d.Title, d.Slug, d.TemplateID, string(d.Status), d.AtsScore,
		d.DesignConfig, d.Content, d.IsPublic, d.SharePasswordHash,
	))
}

func (r *PostgresDocumentRepo) SoftDelete(ctx context.Context, userID, docID uuid.UUID) error {
	tag, err := postgres.Executor(ctx, r.pool).Exec(ctx,
		`UPDATE documents SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND user_id = $2`,
		docID, userID,
	)
	if err != nil {
		return errs.Internal("DB_DELETE_DOCUMENT", "Failed to move document to trash", err)
	}
	if tag.RowsAffected() == 0 {
		return errs.NotFound("NOT_FOUND", "Document not found")
	}
	return nil
}

func (r *PostgresDocumentRepo) Restore(ctx context.Context, userID, docID uuid.UUID) (domain.Document, error) {
	q := fmt.Sprintf(`
		UPDATE documents SET deleted_at = NULL, updated_at = NOW()
		WHERE id = $1 AND user_id = $2
		RETURNING %s
	`, docColumns)
	return scanDocument(postgres.Executor(ctx, r.pool).QueryRow(ctx, q, docID, userID))
}

func (r *PostgresDocumentRepo) TransferOwnership(ctx context.Context, fromUserID, toUserID uuid.UUID) error {
	exec := postgres.Executor(ctx, r.pool)
	rows, err := exec.Query(ctx, `SELECT id, title, slug FROM documents WHERE user_id = $1 FOR UPDATE`, fromUserID)
	if err != nil {
		return errs.Internal("DB_TRANSFER_DOCS", "Failed to read guest documents for transfer", err)
	}
	type docSlug struct {
		id    uuid.UUID
		title string
		slug  string
	}
	var pending []docSlug
	for rows.Next() {
		var item docSlug
		if scanErr := rows.Scan(&item.id, &item.title, &item.slug); scanErr != nil {
			rows.Close()
			return errs.Internal("DB_TRANSFER_DOCS", "Failed to scan guest document", scanErr)
		}
		pending = append(pending, item)
	}
	if rowsErr := rows.Err(); rowsErr != nil {
		rows.Close()
		return errs.Internal("DB_TRANSFER_DOCS", "Failed iterating guest documents", rowsErr)
	}
	rows.Close()

	for _, item := range pending {
		targetSlug := item.slug
		var exists bool
		if err := exec.QueryRow(ctx,
			`SELECT EXISTS(SELECT 1 FROM documents WHERE user_id = $1 AND slug = $2)`,
			toUserID, targetSlug,
		).Scan(&exists); err != nil {
			return errs.Internal("DB_TRANSFER_DOCS", "Failed checking slug collision", err)
		}
		if exists {
			targetSlug = domain.GenerateSlug(item.title)
		}
		if _, err := exec.Exec(ctx,
			`UPDATE documents SET user_id = $2, slug = $3, updated_at = NOW() WHERE id = $1`,
			item.id, toUserID, targetSlug,
		); err != nil {
			return errs.Internal("DB_TRANSFER_DOCS", "Failed transferring document ownership", err)
		}
	}
	return nil
}

func (r *PostgresDocumentRepo) GetPublicBySlug(ctx context.Context, username, slug string) (domain.Document, error) {
	row := postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		SELECT d.id, d.user_id, d.doc_type, d.linked_resume_id, d.title, d.slug, d.template_id, d.status, d.ats_score,
		       d.design_config, d.content, d.is_public, d.share_password_hash, d.view_count, d.download_count,
		       d.deleted_at, d.created_at, d.updated_at
		FROM documents d
		JOIN users u ON u.id = d.user_id
		WHERE u.username = $1 AND d.slug = $2 AND d.is_public = TRUE AND d.deleted_at IS NULL
		LIMIT 1
	`, username, slug)
	doc, err := scanDocument(row)
	if err != nil {
		return domain.Document{}, err
	}
	doc.OwnerUsername = username
	return doc, nil
}

func (r *PostgresDocumentRepo) IncrementViewCount(ctx context.Context, docID uuid.UUID) error {
	_, err := postgres.Executor(ctx, r.pool).Exec(ctx,
		`UPDATE documents SET view_count = view_count + 1 WHERE id = $1`,
		docID,
	)
	return err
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
	var out domain.DocumentVersion
	err := postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		INSERT INTO document_versions (document_id, label, template_id, design_config, content)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id, document_id, label, template_id, design_config, content, created_at
	`, v.DocumentID, v.Label, v.TemplateID, v.DesignConfig, v.Content).Scan(
		&out.ID, &out.DocumentID, &out.Label, &out.TemplateID, &out.DesignConfig, &out.Content, &out.CreatedAt,
	)
	if err != nil {
		return domain.DocumentVersion{}, errs.Internal("DB_CREATE_VERSION", "Failed to save document version", err)
	}
	return out, nil
}

func (r *PostgresVersionRepo) ListByDocument(ctx context.Context, docID uuid.UUID) ([]domain.DocumentVersion, error) {
	rows, err := postgres.Executor(ctx, r.pool).Query(ctx, `
		SELECT id, document_id, label, template_id, design_config, content, created_at
		FROM document_versions
		WHERE document_id = $1
		ORDER BY created_at DESC
		LIMIT 50
	`, docID)
	if err != nil {
		return nil, errs.Internal("DB_LIST_VERSIONS", "Failed to list versions", err)
	}
	defer rows.Close()

	out := make([]domain.DocumentVersion, 0)
	for rows.Next() {
		var v domain.DocumentVersion
		if err := rows.Scan(&v.ID, &v.DocumentID, &v.Label, &v.TemplateID, &v.DesignConfig, &v.Content, &v.CreatedAt); err != nil {
			return nil, errs.Internal("DB_SCAN_VERSION", "Failed to scan version", err)
		}
		out = append(out, v)
	}
	if err := rows.Err(); err != nil {
		return nil, errs.Internal("DB_LIST_VERSIONS", "Failed while reading versions", err)
	}
	return out, nil
}

func (r *PostgresVersionRepo) GetByID(ctx context.Context, docID, versionID uuid.UUID) (domain.DocumentVersion, error) {
	var v domain.DocumentVersion
	err := postgres.Executor(ctx, r.pool).QueryRow(ctx, `
		SELECT id, document_id, label, template_id, design_config, content, created_at
		FROM document_versions
		WHERE id = $1 AND document_id = $2
		LIMIT 1
	`, versionID, docID).Scan(
		&v.ID, &v.DocumentID, &v.Label, &v.TemplateID, &v.DesignConfig, &v.Content, &v.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.DocumentVersion{}, errs.NotFound("NOT_FOUND", "Version not found")
	}
	if err != nil {
		return domain.DocumentVersion{}, errs.Internal("DB_GET_VERSION", "Failed to fetch version", err)
	}
	return v, nil
}
