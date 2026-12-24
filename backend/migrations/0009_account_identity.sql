-- +goose Up
-- Account and identity: confirmed email addresses, a per-user session cutoff,
-- emailed codes and released usernames. The new tables are identity's system
-- paths, so they get no policy and no grant to ezcv_user_scope.

-- Changing users waits for every reader, a running backup included, and every
-- later request waits behind it. Give up after 5 seconds instead: nothing is
-- changed and the migration can be run again. LOCAL: this transaction only.
SET LOCAL lock_timeout = '5s';

ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
-- Access and refresh tokens issued before this moment are refused.
ALTER TABLE users ADD COLUMN IF NOT EXISTS sessions_valid_after TIMESTAMPTZ;

-- One live code per user and purpose; code_hash is an HMAC-SHA256.
CREATE TABLE IF NOT EXISTS email_challenges (
    user_id      UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose      VARCHAR(20)  NOT NULL CHECK (purpose IN ('verify_email', 'change_email', 'reset_password')),
    challenge_id UUID         NOT NULL,
    email        VARCHAR(255) NOT NULL,
    code_hash    TEXT         NOT NULL,
    attempts     SMALLINT     NOT NULL DEFAULT 0,
    sent_at      TIMESTAMPTZ  NOT NULL,
    expires_at   TIMESTAMPTZ  NOT NULL,
    consumed_at  TIMESTAMPTZ,
    PRIMARY KEY (user_id, purpose)
);
CREATE INDEX IF NOT EXISTS idx_email_challenges_expires_at
    ON email_challenges (expires_at);

CREATE TABLE IF NOT EXISTS former_usernames (
    username    VARCHAR(80) PRIMARY KEY,
    user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    released_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_former_usernames_user_id
    ON former_usernames (user_id);

-- Same Supabase Data API lockdown as 0003: RLS on, no policies.
ALTER TABLE email_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE former_usernames ENABLE ROW LEVEL SECURITY;

-- +goose Down
SET LOCAL lock_timeout = '5s';
DROP TABLE IF EXISTS former_usernames;
DROP TABLE IF EXISTS email_challenges;
ALTER TABLE users DROP COLUMN IF EXISTS sessions_valid_after;
ALTER TABLE users DROP COLUMN IF EXISTS email_verified_at;
