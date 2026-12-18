-- name: ClaimKey :execrows
INSERT INTO idempotency_keys (user_id, key, request_hash)
VALUES ($1, $2, $3)
ON CONFLICT (user_id, key) DO NOTHING;

-- name: GetKey :one
SELECT request_hash, status_code, response_body, content_type
FROM idempotency_keys
WHERE user_id = $1 AND key = $2;

-- name: CompleteKey :exec
UPDATE idempotency_keys
SET status_code = $3, response_body = $4, content_type = $5
WHERE user_id = $1 AND key = $2;

-- name: ReleaseKey :exec
DELETE FROM idempotency_keys WHERE user_id = $1 AND key = $2;

-- name: DeleteKeysBefore :execrows
DELETE FROM idempotency_keys WHERE created_at < $1;
