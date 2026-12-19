-- +goose Up
-- Idempotency-Key records for create-style POSTs. status_code = 0 marks a claimed
-- request that is still in progress. Rows older than 24 h are removed by the
-- maintenance job.
CREATE TABLE IF NOT EXISTS idempotency_keys (
    user_id       UUID        NOT NULL,
    key           TEXT        NOT NULL,
    request_hash  BYTEA       NOT NULL,
    status_code   INT         NOT NULL DEFAULT 0,
    response_body BYTEA,
    content_type  TEXT        NOT NULL DEFAULT '',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, key)
);
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_created_at
    ON idempotency_keys (created_at);
-- Same Supabase Data API lockdown as 0003: RLS on, no policies.
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;

-- +goose Down
DROP TABLE IF EXISTS idempotency_keys;
