-- name: ListApplicationsByUser :many
SELECT
    id, user_id, resume_id, cover_letter_id, company, position, status,
    job_url, job_description, salary_range, contacts, notes,
    applied_at, follow_up_at, created_at, updated_at
FROM job_applications
WHERE user_id = $1
ORDER BY updated_at DESC;

-- name: CountApplicationsByUser :one
SELECT COUNT(*)
FROM job_applications
WHERE user_id = $1;

-- name: TransferApplicationsOwnership :exec
UPDATE job_applications
SET user_id = $2, updated_at = NOW()
WHERE user_id = $1;

-- name: GetApplicationByIDForUpdate :one
SELECT
    id, user_id, resume_id, cover_letter_id, company, position, status,
    job_url, job_description, salary_range, contacts, notes,
    applied_at, follow_up_at, created_at, updated_at
FROM job_applications
WHERE id = $1 AND user_id = $2
FOR UPDATE;

-- name: CreateApplication :one
INSERT INTO job_applications (
    user_id, resume_id, cover_letter_id, company, position, status,
    job_url, job_description, salary_range, contacts, notes, applied_at, follow_up_at
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
RETURNING
    id, user_id, resume_id, cover_letter_id, company, position, status,
    job_url, job_description, salary_range, contacts, notes,
    applied_at, follow_up_at, created_at, updated_at;

-- name: SaveApplication :one
UPDATE job_applications
SET resume_id = $3,
    cover_letter_id = $4,
    company = $5,
    position = $6,
    status = $7,
    job_url = $8,
    job_description = $9,
    salary_range = $10,
    contacts = $11,
    notes = $12,
    applied_at = $13,
    follow_up_at = $14,
    updated_at = NOW()
WHERE id = $1 AND user_id = $2
RETURNING
    id, user_id, resume_id, cover_letter_id, company, position, status,
    job_url, job_description, salary_range, contacts, notes,
    applied_at, follow_up_at, created_at, updated_at;

-- name: DeleteApplication :execrows
DELETE FROM job_applications
WHERE id = $1 AND user_id = $2;
