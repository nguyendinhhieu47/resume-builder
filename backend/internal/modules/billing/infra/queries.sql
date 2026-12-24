-- name: GetCreditAccount :one
SELECT user_id, free_balance, paid_balance, trial_decided_at
FROM credit_accounts
WHERE user_id = $1;

-- name: CreateCreditAccount :exec
-- Locks the users row first, as a deletion does: see domain/ports.go. Inserts
-- nothing when the user is gone.
INSERT INTO credit_accounts (user_id)
SELECT u.id FROM users u WHERE u.id = $1 FOR KEY SHARE
ON CONFLICT (user_id) DO NOTHING;

-- name: GetCreditAccountForUpdate :one
SELECT user_id, free_balance, paid_balance, trial_decided_at
FROM credit_accounts
WHERE user_id = $1
FOR UPDATE;

-- name: AddCreditEntry :execrows
-- One statement, so that the balance and its history cannot disagree.
WITH changed AS (
    UPDATE credit_accounts
    SET free_balance = free_balance + CASE WHEN sqlc.arg(kind)::text = 'free' THEN sqlc.arg(delta)::int ELSE 0 END,
        paid_balance = paid_balance + CASE WHEN sqlc.arg(kind)::text = 'paid' THEN sqlc.arg(delta)::int ELSE 0 END
    WHERE user_id = sqlc.arg(user_id)::uuid
    RETURNING user_id
)
INSERT INTO credit_entries (user_id, kind, delta, reason, order_id, request_id, transaction_id, note, created_at)
SELECT changed.user_id, sqlc.arg(kind)::text, sqlc.arg(delta)::int, sqlc.arg(reason)::text,
       sqlc.narg(order_id)::uuid, sqlc.narg(request_id)::uuid, sqlc.narg(transaction_id)::uuid,
       sqlc.arg(note)::text, sqlc.arg(created_at)::timestamptz
FROM changed;

-- name: DecideTrial :exec
UPDATE credit_accounts
SET trial_decided_at = sqlc.arg(at)::timestamptz
WHERE user_id = $1;

-- name: ClaimTrialAddress :execrows
INSERT INTO trial_addresses (address_hash, granted_at)
VALUES ($1, $2)
ON CONFLICT (address_hash) DO NOTHING;

-- name: ListCreditHistory :many
-- The row of a returned credit is its hold.
SELECT e.id, e.kind, e.delta, e.reason, e.created_at, o.pack, r.feature,
       COALESCE(r.state = 'returned', FALSE)::boolean AS returned
FROM credit_entries e
LEFT JOIN credit_orders o ON o.id = e.order_id
LEFT JOIN ai_requests r ON r.id = e.request_id
WHERE e.user_id = sqlc.arg(user_id)::uuid
  AND e.reason <> 'return'
  AND (sqlc.arg(before)::bigint = 0 OR e.id < sqlc.arg(before)::bigint)
ORDER BY e.id DESC
LIMIT sqlc.arg(max_rows)::int;

-- name: CreateAIRequest :exec
INSERT INTO ai_requests (id, user_id, feature, kind, state, month, model, created_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8);

-- name: GetAIRequest :one
SELECT * FROM ai_requests WHERE id = $1;

-- name: GetAIRequestForUpdate :one
SELECT * FROM ai_requests WHERE id = $1 FOR UPDATE;

-- name: FinishAIRequest :exec
UPDATE ai_requests
SET state = $2, input_tokens = $3, output_tokens = $4, cost_micros = $5,
    settled_at = sqlc.arg(settled_at)::timestamptz
WHERE id = $1;

-- name: CountReturnedOrHeldAIRequests :one
SELECT count(*) FROM ai_requests
WHERE user_id = sqlc.arg(user_id)::uuid
  AND kind <> 'unlimited'
  AND (state = 'held' OR (state = 'returned' AND settled_at >= sqlc.arg(since)::timestamptz));

-- name: ListStaleAIRequests :many
SELECT id FROM ai_requests
WHERE state = 'held'
  AND created_at < sqlc.arg(before)::timestamptz
  AND (sqlc.narg(user_id)::uuid IS NULL OR user_id = sqlc.narg(user_id)::uuid)
ORDER BY created_at
LIMIT sqlc.arg(max_rows)::int;

-- name: GetBudgetMonth :one
SELECT trial_micros, total_micros FROM ai_budget_months WHERE month = $1;

-- name: ReserveBudget :execrows
-- Of several requests at once only those that fit get a row. This is
-- domain.Spend.Fits, for a new month and for a running one.
INSERT INTO ai_budget_months AS m (month, trial_micros, total_micros)
SELECT sqlc.arg(month)::date, sqlc.arg(add_trial)::bigint, sqlc.arg(add_total)::bigint
WHERE sqlc.arg(add_total)::bigint <= sqlc.arg(limit_total)::bigint
  AND (sqlc.arg(add_trial)::bigint = 0 OR sqlc.arg(add_trial)::bigint <= sqlc.arg(limit_trial)::bigint)
ON CONFLICT (month) DO UPDATE
SET trial_micros = m.trial_micros + EXCLUDED.trial_micros,
    total_micros = m.total_micros + EXCLUDED.total_micros
WHERE m.total_micros + EXCLUDED.total_micros <= sqlc.arg(limit_total)::bigint
  AND (EXCLUDED.trial_micros = 0 OR m.trial_micros + EXCLUDED.trial_micros <= sqlc.arg(limit_trial)::bigint);

-- name: AdjustBudgetMonth :exec
-- A month somebody reset by hand stops at zero instead of failing: a request
-- that cannot be settled would keep its credit.
UPDATE ai_budget_months
SET trial_micros = GREATEST(trial_micros + sqlc.arg(by_trial)::bigint, 0),
    total_micros = GREATEST(total_micros + sqlc.arg(by_total)::bigint, 0)
WHERE month = $1;
