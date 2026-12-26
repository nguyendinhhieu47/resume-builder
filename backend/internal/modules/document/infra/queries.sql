-- name: ListActiveDocumentsByUser :many
SELECT
    id, user_id, doc_type, linked_resume_id, title, slug, template_id, status, ats_score,
    design_config, content, is_public, share_password_hash, view_count, download_count,
    deleted_at, created_at, updated_at
FROM documents
WHERE user_id = $1 AND deleted_at IS NULL
ORDER BY updated_at DESC;

-- name: ListActiveDocumentSummariesByUser :many
SELECT
    id, user_id, doc_type, linked_resume_id, title, slug, template_id, status, ats_score,
    is_public, share_password_hash, view_count, download_count,
    deleted_at, created_at, updated_at
FROM documents
WHERE user_id = $1 AND deleted_at IS NULL
ORDER BY updated_at DESC;

-- name: ListTrashedDocumentSummariesByUser :many
SELECT
    id, user_id, doc_type, linked_resume_id, title, slug, template_id, status, ats_score,
    is_public, share_password_hash, view_count, download_count,
    deleted_at, created_at, updated_at
FROM documents
WHERE user_id = $1 AND deleted_at IS NOT NULL AND deleted_at > NOW() - INTERVAL '30 days'
ORDER BY deleted_at DESC;

-- name: ListTrashedDocumentsByUser :many
SELECT
    id, user_id, doc_type, linked_resume_id, title, slug, template_id, status, ats_score,
    design_config, content, is_public, share_password_hash, view_count, download_count,
    deleted_at, created_at, updated_at
FROM documents
WHERE user_id = $1 AND deleted_at IS NOT NULL AND deleted_at > NOW() - INTERVAL '30 days'
ORDER BY deleted_at DESC;

-- name: CountActiveDocumentsByUser :one
SELECT COUNT(*)
FROM documents
WHERE user_id = $1 AND deleted_at IS NULL;

-- name: CountDocumentsByUser :one
SELECT
    COUNT(*) FILTER (WHERE deleted_at IS NULL) AS active,
    COUNT(*) AS stored
FROM documents
WHERE user_id = $1;

-- name: GetLatestActiveResume :one
SELECT
    id, user_id, doc_type, linked_resume_id, title, slug, template_id, status, ats_score,
    design_config, content, is_public, share_password_hash, view_count, download_count,
    deleted_at, created_at, updated_at
FROM documents
WHERE user_id = $1 AND doc_type = 'resume' AND deleted_at IS NULL
ORDER BY updated_at DESC
LIMIT 1;

-- name: GetDocumentByID :one
SELECT
    id, user_id, doc_type, linked_resume_id, title, slug, template_id, status, ats_score,
    design_config, content, is_public, share_password_hash, view_count, download_count,
    deleted_at, created_at, updated_at
FROM documents
WHERE id = $1 AND user_id = $2
LIMIT 1;

-- name: GetDocumentByIDForUpdate :one
SELECT
    id, user_id, doc_type, linked_resume_id, title, slug, template_id, status, ats_score,
    design_config, content, is_public, share_password_hash, view_count, download_count,
    deleted_at, created_at, updated_at
FROM documents
WHERE id = $1 AND user_id = $2
FOR UPDATE;

-- name: CreateDocument :one
INSERT INTO documents (
    user_id, doc_type, linked_resume_id, title, slug, template_id,
    status, ats_score, design_config, content, is_public
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
RETURNING
    id, user_id, doc_type, linked_resume_id, title, slug, template_id, status, ats_score,
    design_config, content, is_public, share_password_hash, view_count, download_count,
    deleted_at, created_at, updated_at;

-- name: SaveDocument :one
UPDATE documents
SET title = $3,
    slug = $4,
    template_id = $5,
    status = $6,
    ats_score = $7,
    design_config = $8,
    content = $9,
    is_public = $10,
    share_password_hash = $11,
    updated_at = NOW()
WHERE id = $1 AND user_id = $2
RETURNING
    id, user_id, doc_type, linked_resume_id, title, slug, template_id, status, ats_score,
    design_config, content, is_public, share_password_hash, view_count, download_count,
    deleted_at, created_at, updated_at;

-- name: SoftDeleteDocument :execrows
UPDATE documents
SET deleted_at = NOW(), updated_at = NOW()
WHERE id = $1 AND user_id = $2;

-- name: DeleteDocumentsTrashedBefore :execrows
DELETE FROM documents
WHERE deleted_at < $1;

-- name: RestoreDocument :one
UPDATE documents
SET deleted_at = NULL, updated_at = NOW()
WHERE id = $1 AND user_id = $2
RETURNING
    id, user_id, doc_type, linked_resume_id, title, slug, template_id, status, ats_score,
    design_config, content, is_public, share_password_hash, view_count, download_count,
    deleted_at, created_at, updated_at;

-- name: ListDocumentsForOwnershipTransfer :many
SELECT id, title, slug
FROM documents
WHERE user_id = $1
FOR UPDATE;

-- name: DocumentSlugExistsForUser :one
SELECT EXISTS(
    SELECT 1
    FROM documents
    WHERE user_id = $1 AND slug = $2
);

-- name: UpdateDocumentOwnerAndSlug :exec
UPDATE documents
SET user_id = $2, slug = $3, updated_at = NOW()
WHERE id = $1;

-- name: GetPublicDocumentBySlug :one
SELECT
    d.id, d.user_id, d.doc_type, d.linked_resume_id, d.title, d.slug, d.template_id, d.status, d.ats_score,
    d.design_config, d.content, d.is_public, d.share_password_hash, d.view_count, d.download_count,
    d.deleted_at, d.created_at, d.updated_at
FROM documents d
JOIN users u ON u.id = d.user_id
WHERE u.username = $1 AND d.slug = $2 AND d.is_public = TRUE AND d.deleted_at IS NULL
LIMIT 1;

-- name: GetCurrentUsernameForPublicDocument :one
-- A name somebody holds now is not a former name, even while its row remains.
SELECT u.username
FROM former_usernames f
JOIN users u ON u.id = f.user_id
JOIN documents d ON d.user_id = u.id
WHERE f.username = sqlc.arg(former_username) AND d.slug = sqlc.arg(slug)
    AND d.is_public = TRUE AND d.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM users h WHERE h.username = f.username)
LIMIT 1;

-- name: IncrementDocumentViewCount :exec
UPDATE documents
SET view_count = view_count + 1
WHERE id = $1;

-- name: CreateDocumentVersion :one
INSERT INTO document_versions (document_id, label, template_id, design_config, content)
VALUES ($1, $2, $3, $4, $5)
RETURNING id, document_id, label, template_id, design_config, content, created_at;

-- name: ListDocumentVersions :many
SELECT id, document_id, label, template_id, created_at
FROM document_versions
WHERE document_id = $1
ORDER BY created_at DESC
LIMIT 50;

-- name: GetDocumentVersionByID :one
SELECT id, document_id, label, template_id, design_config, content, created_at
FROM document_versions
WHERE id = $1 AND document_id = $2
LIMIT 1;

-- name: PruneDocumentVersions :execrows
DELETE FROM document_versions AS dv
WHERE dv.id IN (
    SELECT v.id
    FROM document_versions AS v
    WHERE v.document_id = sqlc.arg(document_id)
    ORDER BY v.created_at DESC, v.id DESC
    OFFSET sqlc.arg(keep)
);
