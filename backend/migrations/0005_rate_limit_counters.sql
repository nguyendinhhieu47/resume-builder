-- +goose Up
-- Shared fixed-window rate limit counters so limits hold across serverless instances.
-- Rows older than the longest window are removed by the maintenance job.
CREATE TABLE IF NOT EXISTS rate_limit_counters (
    key          TEXT        NOT NULL,
    window_start TIMESTAMPTZ NOT NULL,
    count        INT         NOT NULL,
    PRIMARY KEY (key, window_start)
);
CREATE INDEX IF NOT EXISTS idx_rate_limit_counters_window_start
    ON rate_limit_counters (window_start);
-- Same Supabase Data API lockdown as 0003: RLS on, no policies.
ALTER TABLE rate_limit_counters ENABLE ROW LEVEL SECURITY;

-- +goose Down
DROP TABLE IF EXISTS rate_limit_counters;
