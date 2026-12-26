-- name: CreateAgentToken :one
INSERT INTO agent_tokens (
    user_id, kind, name, token_prefix, token_hash, scopes, document_id, expires_at, hard_expires_at
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
RETURNING
    id, user_id, kind, name, token_prefix, token_hash, scopes, document_id,
    client_name, last_used_at, expires_at, hard_expires_at, revoked_at, created_at;

-- name: CountActiveAgentTokensByKind :one
SELECT COUNT(*)
FROM agent_tokens
WHERE user_id = $1
  AND kind = $2
  AND revoked_at IS NULL
  AND (expires_at IS NULL OR expires_at > NOW())
  AND (hard_expires_at IS NULL OR hard_expires_at > NOW());

-- name: ListAgentTokensByUserAndKind :many
SELECT
    id, user_id, kind, name, token_prefix, token_hash, scopes, document_id,
    client_name, last_used_at, expires_at, hard_expires_at, revoked_at, created_at
FROM agent_tokens
WHERE user_id = $1 AND kind = $2 AND revoked_at IS NULL
  -- A pairing that ran out cannot come back. A token that did is still shown, so its owner sees why.
  AND (kind <> 'pair' OR (expires_at > NOW() AND hard_expires_at > NOW()))
ORDER BY created_at DESC;

-- name: DeleteEndedPairings :execrows
DELETE FROM agent_tokens
WHERE kind = 'pair' AND hard_expires_at < $1;

-- name: GetAgentTokenByHashWithOwner :one
SELECT
    t.id, t.user_id, t.kind, t.name, t.token_prefix, t.token_hash, t.scopes, t.document_id,
    t.client_name, t.last_used_at, t.expires_at, t.hard_expires_at, t.revoked_at, t.created_at,
    u.role AS owner_role, u.is_anonymous AS owner_is_anonymous
FROM agent_tokens t
JOIN users u ON u.id = t.user_id
WHERE t.token_hash = $1
LIMIT 1;

-- name: TouchAgentTokenUsage :exec
UPDATE agent_tokens
SET last_used_at = sqlc.arg('last_used_at'),
    expires_at = COALESCE(sqlc.narg('next_expires_at'), expires_at)
WHERE id = sqlc.arg('id');

-- name: SetAgentTokenClientNameIfEmpty :exec
UPDATE agent_tokens
SET client_name = $2
WHERE id = $1 AND (client_name IS NULL OR client_name = '');

-- name: RevokeAgentToken :execrows
UPDATE agent_tokens
SET revoked_at = NOW()
WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL;

-- name: RevokeAllAgentTokensByUser :exec
UPDATE agent_tokens
SET revoked_at = NOW()
WHERE user_id = $1 AND revoked_at IS NULL;

-- name: CreateAgentAuditLog :one
INSERT INTO agent_audit_logs (user_id, token_id, client_name, tool_name, target_id, version_id, status)
VALUES ($1, $2, $3, $4, $5, $6, $7)
RETURNING id, user_id, token_id, client_name, tool_name, target_id, version_id, status, created_at;

-- name: ListAgentAuditLogsByUser :many
SELECT id, user_id, token_id, client_name, tool_name, target_id, version_id, status, created_at
FROM agent_audit_logs
WHERE user_id = $1
ORDER BY created_at DESC
LIMIT $2;

-- name: ListAgentAuditLogsByUserSince :many
SELECT id, user_id, token_id, client_name, tool_name, target_id, version_id, status, created_at
FROM agent_audit_logs
WHERE user_id = $1 AND created_at > $2
ORDER BY created_at ASC
LIMIT $3;

-- name: DeleteAgentAuditLogsBefore :execrows
DELETE FROM agent_audit_logs
WHERE created_at < $1;
