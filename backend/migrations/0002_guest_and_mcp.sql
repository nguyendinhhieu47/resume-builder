-- +goose Up
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_anonymous BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE users ADD COLUMN IF NOT EXISTS upgraded_at TIMESTAMPTZ;

-- +goose StatementBegin
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'users_registered_has_credentials'
    ) THEN
        ALTER TABLE users ADD CONSTRAINT users_registered_has_credentials
            CHECK (is_anonymous OR (email IS NOT NULL AND password_hash IS NOT NULL));
    END IF;
END $$;
-- +goose StatementEnd

CREATE INDEX IF NOT EXISTS idx_users_anon_last_seen ON users(last_seen_at) WHERE is_anonymous;

CREATE TABLE IF NOT EXISTS agent_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind VARCHAR(8) NOT NULL CHECK (kind IN ('pat', 'pair')),
    name VARCHAR(120) NOT NULL,
    token_prefix VARCHAR(24) NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    scopes TEXT[] NOT NULL DEFAULT '{documents:read}',
    document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
    client_name VARCHAR(120),
    last_used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    hard_expires_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_tokens_user ON agent_tokens(user_id) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS agent_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_id UUID REFERENCES agent_tokens(id) ON DELETE SET NULL,
    client_name VARCHAR(120),
    tool_name VARCHAR(80) NOT NULL,
    target_id UUID,
    version_id UUID,
    status VARCHAR(16) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_audit_user ON agent_audit_logs(user_id, created_at DESC);

-- +goose Down
DROP TABLE IF EXISTS agent_audit_logs;
DROP TABLE IF EXISTS agent_tokens;
DROP INDEX IF EXISTS idx_users_anon_last_seen;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_registered_has_credentials;
ALTER TABLE users DROP COLUMN IF EXISTS upgraded_at;
ALTER TABLE users DROP COLUMN IF EXISTS last_seen_at;
ALTER TABLE users DROP COLUMN IF EXISTS is_anonymous;
-- email and password_hash stay nullable: guest rows have neither, and
-- restoring NOT NULL would fail or require deleting those users.
