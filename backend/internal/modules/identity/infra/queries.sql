-- name: CreateUser :one
INSERT INTO users (email, username, password_hash, name, role, is_anonymous)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING
    id, email, username, password_hash, name, role, avatar_url, totp_enabled,
    created_at, updated_at, is_anonymous, last_seen_at, upgraded_at,
    email_verified_at, sessions_valid_after;

-- name: GetUserByEmail :one
SELECT
    id, email, username, password_hash, name, role, avatar_url, totp_enabled,
    created_at, updated_at, is_anonymous, last_seen_at, upgraded_at,
    email_verified_at, sessions_valid_after
FROM users
WHERE email = $1 AND is_anonymous = FALSE
LIMIT 1;

-- name: GetUserByID :one
SELECT
    id, email, username, password_hash, name, role, avatar_url, totp_enabled,
    created_at, updated_at, is_anonymous, last_seen_at, upgraded_at,
    email_verified_at, sessions_valid_after
FROM users
WHERE id = $1
LIMIT 1;

-- name: GetUserByIDForUpdate :one
SELECT
    id, email, username, password_hash, name, role, avatar_url, totp_enabled,
    created_at, updated_at, is_anonymous, last_seen_at, upgraded_at,
    email_verified_at, sessions_valid_after
FROM users
WHERE id = $1
FOR UPDATE;

-- name: UpgradeUser :one
UPDATE users
SET email = $2,
    username = $3,
    password_hash = $4,
    name = $5,
    role = $6,
    is_anonymous = FALSE,
    upgraded_at = $7,
    updated_at = NOW(),
    last_seen_at = NOW()
WHERE id = $1
RETURNING
    id, email, username, password_hash, name, role, avatar_url, totp_enabled,
    created_at, updated_at, is_anonymous, last_seen_at, upgraded_at,
    email_verified_at, sessions_valid_after;

-- name: DeleteUserByID :exec
DELETE FROM users
WHERE id = $1;

-- name: TouchUserLastSeen :exec
UPDATE users
SET last_seen_at = NOW()
WHERE id = $1;

-- name: DeleteAnonymousInactiveUsers :execrows
DELETE FROM users
WHERE is_anonymous = TRUE AND last_seen_at < $1;

-- name: InvalidateUserSessions :one
UPDATE users
SET sessions_valid_after = clock_timestamp()
WHERE id = $1
RETURNING sessions_valid_after;

-- name: SaveRefreshToken :exec
INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at)
VALUES ($1, $2, $3, $4);

-- name: SaveRefreshTokenCreatedAt :exec
INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at, created_at)
VALUES ($1, $2, $3, $4, $5);

-- name: ConsumeRefreshToken :one
-- Locks the row, stamps consumed_at only on first use and returns the prior value.
UPDATE refresh_tokens AS rt
SET consumed_at = COALESCE(old.consumed_at, sqlc.arg(now)::timestamptz)
FROM (
    SELECT cur.id, cur.consumed_at
    FROM refresh_tokens AS cur
    WHERE cur.token_hash = $1 AND cur.expires_at > sqlc.arg(now)::timestamptz
    FOR UPDATE
) AS old
WHERE rt.id = old.id
RETURNING rt.user_id, rt.family_id, rt.created_at, old.consumed_at AS previously_consumed_at;

-- name: DeleteExpiredRefreshTokens :execrows
DELETE FROM refresh_tokens
WHERE expires_at <= $1;

-- name: RevokeAllRefreshTokensByUser :exec
DELETE FROM refresh_tokens
WHERE user_id = $1;
