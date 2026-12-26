-- +goose Up
-- Deleting a user follows this foreign key; the old index covers only live tokens.
CREATE INDEX IF NOT EXISTS idx_agent_tokens_user_id ON agent_tokens (user_id);
DROP INDEX IF EXISTS idx_agent_tokens_user;

-- The bank transfer pages look entries up by their transfer.
CREATE INDEX IF NOT EXISTS idx_credit_entries_transaction_id
    ON credit_entries (transaction_id) WHERE transaction_id IS NOT NULL;

-- No query uses this one.
DROP INDEX IF EXISTS idx_refresh_tokens_family_id;

-- +goose Down
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family_id ON refresh_tokens (family_id);
DROP INDEX IF EXISTS idx_credit_entries_transaction_id;
CREATE INDEX IF NOT EXISTS idx_agent_tokens_user ON agent_tokens (user_id) WHERE revoked_at IS NULL;
DROP INDEX IF EXISTS idx_agent_tokens_user_id;
