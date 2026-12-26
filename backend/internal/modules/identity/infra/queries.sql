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
-- The outer conditions are checked again on the locked row: a guest who comes
-- back while this runs is kept.
DELETE FROM users
WHERE users.is_anonymous = TRUE AND users.last_seen_at < $1
  AND users.id IN (
    SELECT old.id FROM users AS old
    WHERE old.is_anonymous = TRUE AND old.last_seen_at < $1
    ORDER BY old.last_seen_at
    LIMIT sqlc.arg(batch)::int
  );

-- name: InvalidateUserSessions :one
UPDATE users
SET sessions_valid_after = clock_timestamp()
WHERE id = $1
RETURNING sessions_valid_after;

-- name: MarkUserEmailVerified :execrows
UPDATE users
SET email_verified_at = sqlc.arg(at)::timestamptz,
    updated_at = NOW()
WHERE id = $1 AND email = sqlc.arg(email)::text AND email_verified_at IS NULL;

-- name: ResetUserPassword :execrows
UPDATE users
SET password_hash = sqlc.arg(password_hash)::text,
    email_verified_at = COALESCE(email_verified_at, sqlc.arg(at)::timestamptz),
    updated_at = NOW()
WHERE id = $1 AND email = sqlc.arg(email)::text;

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

-- name: RevokeAllRefreshTokensByToken :execrows
-- A consumed token still names its user.
DELETE FROM refresh_tokens
WHERE user_id = (SELECT owner.user_id FROM refresh_tokens AS owner WHERE owner.token_hash = $1);

-- name: StartEmailChallenge :execrows
-- One statement, so that of two parallel requests only one gets past the cooldown.
INSERT INTO email_challenges AS c (user_id, purpose, challenge_id, email, code_hash, sent_at, expires_at)
VALUES ($1, $2, $3, $4, $5, $6, $7)
ON CONFLICT (user_id, purpose) DO UPDATE
SET challenge_id = EXCLUDED.challenge_id,
    email = EXCLUDED.email,
    code_hash = EXCLUDED.code_hash,
    attempts = 0,
    sent_at = EXCLUDED.sent_at,
    expires_at = EXCLUDED.expires_at,
    consumed_at = NULL
WHERE c.sent_at <= sqlc.arg(cooldown_before)::timestamptz;

-- name: GetEmailChallenge :one
SELECT user_id, purpose, challenge_id, email, code_hash, attempts, sent_at, expires_at, consumed_at
FROM email_challenges
WHERE user_id = $1 AND purpose = $2;

-- name: SpendEmailChallengeAttempt :one
UPDATE email_challenges
SET attempts = attempts + 1
WHERE user_id = $1 AND purpose = $2
  AND consumed_at IS NULL
  AND expires_at > sqlc.arg(now)::timestamptz
  AND attempts < sqlc.arg(max_attempts)::int
RETURNING user_id, purpose, challenge_id, email, code_hash, attempts, sent_at, expires_at, consumed_at;

-- name: ConsumeEmailChallenge :execrows
UPDATE email_challenges
SET consumed_at = sqlc.arg(now)::timestamptz
WHERE user_id = $1 AND purpose = $2 AND challenge_id = $3 AND consumed_at IS NULL;

-- name: DeleteEmailChallenge :exec
DELETE FROM email_challenges
WHERE user_id = $1 AND purpose = $2 AND challenge_id = $3;

-- name: DeleteExpiredEmailChallenges :execrows
DELETE FROM email_challenges
WHERE expires_at < $1;

-- name: UpdateUserProfile :one
UPDATE users
SET name = $2,
    username = $3,
    updated_at = NOW()
WHERE id = $1
RETURNING
    id, email, username, password_hash, name, role, avatar_url, totp_enabled,
    created_at, updated_at, is_anonymous, last_seen_at, upgraded_at,
    email_verified_at, sessions_valid_after;

-- name: ChangeUserEmail :execrows
UPDATE users
SET email = sqlc.arg(email)::text,
    email_verified_at = sqlc.arg(at)::timestamptz,
    updated_at = NOW()
WHERE id = $1;

-- name: ChangeUserPassword :execrows
UPDATE users
SET password_hash = sqlc.arg(password_hash)::text,
    updated_at = NOW()
WHERE id = $1;

-- name: DeleteEmailChallengeByPurpose :exec
DELETE FROM email_challenges
WHERE user_id = $1 AND purpose = $2;

-- name: LockUsername :exec
-- Held until the transaction ends.
SELECT pg_advisory_xact_lock(hashtextextended('username:' || sqlc.arg(username)::text, 0));

-- name: UsernameHeldByOther :one
SELECT (
    EXISTS (SELECT 1 FROM users u WHERE u.username = sqlc.arg(username)::text AND u.id <> sqlc.arg(user_id)::uuid)
    OR EXISTS (SELECT 1 FROM former_usernames f WHERE f.username = sqlc.arg(username)::text AND f.user_id <> sqlc.arg(user_id)::uuid)
)::boolean AS held;

-- name: UsernameReleasedBy :one
SELECT EXISTS (
    SELECT 1 FROM former_usernames WHERE username = sqlc.arg(username)::text AND user_id = sqlc.arg(user_id)::uuid
)::boolean AS released;

-- name: CountReleasedUsernames :one
SELECT COUNT(*) FROM former_usernames
WHERE user_id = $1
  AND released_at > sqlc.arg(since)::timestamptz
  AND username <> sqlc.arg(except_username)::text;

-- name: ReleaseUsername :exec
-- A row another user holds is left as it is.
INSERT INTO former_usernames AS f (username, user_id, released_at)
VALUES ($1, $2, $3)
ON CONFLICT (username) DO UPDATE
SET released_at = EXCLUDED.released_at
WHERE f.user_id = EXCLUDED.user_id;
