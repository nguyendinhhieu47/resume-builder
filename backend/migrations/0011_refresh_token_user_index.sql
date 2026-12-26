-- +goose Up
-- Signing out, password changes and guest cleanup find tokens by user; without
-- this each of them, and every deleted user, scans the whole table.
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens (user_id);

-- +goose Down
DROP INDEX IF EXISTS idx_refresh_tokens_user_id;
