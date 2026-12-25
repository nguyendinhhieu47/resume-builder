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

-- name: HadTrial :one
SELECT EXISTS (
    SELECT 1 FROM credit_entries WHERE user_id = sqlc.arg(user_id)::uuid AND reason = 'trial'
)::boolean;

-- name: ClaimTrialAddress :execrows
INSERT INTO trial_addresses (address_hash, granted_at)
VALUES ($1, $2)
ON CONFLICT (address_hash) DO NOTHING;

-- name: ListCreditHistory :many
-- The row of a returned credit is its hold.
-- A refund can also take credits that the owner gave to somebody else than the
-- buyer of the order: the code of the order is only for the buyer.
SELECT e.id, e.kind, e.delta, e.reason, e.created_at, o.pack, r.feature,
       COALESCE(CASE WHEN o.user_id = e.user_id THEN o.code END, '')::text AS order_code,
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
-- A returned one that cost nothing does not count: see domain.MaxReturnsPerDay.
SELECT count(*) FROM ai_requests
WHERE user_id = sqlc.arg(user_id)::uuid
  AND kind <> 'unlimited'
  AND (state = 'held' OR (state = 'returned' AND cost_micros > 0 AND settled_at >= sqlc.arg(since)::timestamptz));

-- name: ListStaleAIRequests :many
SELECT id FROM ai_requests
WHERE state = 'held'
  AND created_at < sqlc.arg(before)::timestamptz
  AND (sqlc.narg(user_id)::uuid IS NULL OR user_id = sqlc.narg(user_id)::uuid)
ORDER BY created_at
LIMIT sqlc.arg(max_rows)::int;

-- name: GetBudgetMonth :one
SELECT trial_micros, total_micros FROM ai_budget_months WHERE month = $1;

-- name: ReserveBudget :one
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
  AND (EXCLUDED.trial_micros = 0 OR m.trial_micros + EXCLUDED.trial_micros <= sqlc.arg(limit_trial)::bigint)
RETURNING trial_micros, total_micros;

-- name: AdjustBudgetMonth :exec
-- A month somebody reset by hand stops at zero instead of failing: a request
-- that cannot be settled would keep its credit.
UPDATE ai_budget_months
SET trial_micros = GREATEST(trial_micros + sqlc.arg(by_trial)::bigint, 0),
    total_micros = GREATEST(total_micros + sqlc.arg(by_total)::bigint, 0)
WHERE month = $1;

-- name: GetAlertedPercent :one
-- No row when the owner was told about another limit.
SELECT alerted_percent FROM ai_budget_months
WHERE month = $1 AND alerted_limit_micros = sqlc.arg(limit_micros)::bigint;

-- name: SetAlertedPercent :exec
UPDATE ai_budget_months
SET alerted_percent = CASE WHEN alerted_limit_micros = sqlc.arg(limit_micros)::bigint
                           THEN GREATEST(alerted_percent, sqlc.arg(percent)::smallint)
                           ELSE sqlc.arg(percent)::smallint END,
    alerted_limit_micros = sqlc.arg(limit_micros)::bigint
WHERE month = $1;

-- name: CreateCreditOrder :exec
INSERT INTO credit_orders (id, user_id, code, pack, price_vnd, credits, created_at)
VALUES ($1, $2, $3, $4, $5, $6, $7);

-- name: FindReusableOrder :one
SELECT o.* FROM credit_orders o
WHERE o.user_id = sqlc.arg(user_id)::uuid
  AND o.pack = sqlc.arg(pack)::text
  AND o.created_at > sqlc.arg(after)::timestamptz
  AND o.paid_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM bank_transactions t WHERE t.order_id = o.id)
ORDER BY o.created_at DESC
LIMIT 1;

-- name: CountCreditOrders :one
SELECT count(*) FROM credit_orders
WHERE user_id = sqlc.arg(user_id)::uuid
  AND created_at >= sqlc.arg(since)::timestamptz;

-- name: GetCreditOrder :one
-- With what all transfers for it brought. Money paid back or dismissed does not
-- count, nor what may be a second report of the same money. The credits are
-- those its buyer got: the owner may have given some to somebody else. What was
-- paid back, and the credits it had bought, is told apart.
SELECT sqlc.embed(o),
       COALESCE((SELECT sum(t.amount_vnd) FROM bank_transactions t WHERE t.order_id = o.id AND t.state NOT IN ('refunded', 'dismissed')
                 AND NOT (t.state = 'attention' AND t.attention_reason = 'possible_repeat')), 0)::bigint AS received_vnd,
       COALESCE((SELECT sum(e.delta) FROM credit_entries e JOIN bank_transactions t ON t.id = e.transaction_id
                 WHERE t.order_id = o.id AND e.user_id = o.user_id AND e.delta > 0), 0)::bigint AS received_credits,
       COALESCE((SELECT sum(t.amount_vnd) FROM bank_transactions t WHERE t.order_id = o.id AND t.state = 'refunded'), 0)::bigint AS refunded_vnd,
       COALESCE((SELECT sum(e.delta) FROM credit_entries e JOIN bank_transactions t ON t.id = e.transaction_id
                 WHERE t.order_id = o.id AND t.state = 'refunded' AND e.user_id = o.user_id AND e.delta > 0), 0)::bigint AS refunded_credits
FROM credit_orders o
WHERE o.id = sqlc.arg(id)::uuid
  AND o.user_id = sqlc.arg(user_id)::uuid;

-- name: ListCreditOrdersByCode :many
SELECT * FROM credit_orders WHERE code = ANY(sqlc.arg(codes)::text[]);

-- name: MarkCreditOrderPaid :exec
UPDATE credit_orders
SET paid_at = COALESCE(paid_at, sqlc.arg(at)::timestamptz)
WHERE id = $1;

-- name: LockTransfers :exec
-- Held until the transaction ends. Transfers are few and quick to store, and one
-- can be like another in many ways, so they are taken in one after the other.
SELECT pg_advisory_xact_lock(hashtextextended('bank_transfers', 0));

-- name: ListRelatedTransactions :many
-- What Compare in billing's domain needs. Run LockTransfers first, as a
-- statement of its own: this one must see what the last holder committed.
SELECT id, source, provider_tx_id, other_tx_id, other_reference, account, amount_vnd, reference, order_id, occurred_at,
       (COALESCE(attention_reason, '') = 'unreadable')::boolean AS unreadable
FROM bank_transactions
WHERE provider = sqlc.arg(provider)::text
  AND (provider_tx_id = sqlc.arg(tx_id)::text
    OR (source <> sqlc.arg(source)::text AND (
           other_tx_id = sqlc.arg(tx_id)::text
        OR (reference <> '' AND reference = sqlc.arg(reference)::text)
        OR order_id = sqlc.narg(order_id)::uuid)));

-- name: SetTransactionCounterpart :exec
UPDATE bank_transactions
SET other_tx_id = sqlc.arg(other_tx_id)::text, other_reference = sqlc.arg(other_reference)::text
WHERE id = $1;

-- name: AddBankTransaction :exec
INSERT INTO bank_transactions (id, provider, provider_tx_id, source, account, amount_vnd, content, reference, order_id, state, occurred_at, created_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'attention', $10, $11);

-- name: DecideBankTransaction :exec
UPDATE bank_transactions
SET state = sqlc.arg(state)::text,
    attention_reason = sqlc.narg(reason)::text,
    credits_granted = sqlc.arg(credits)::int
WHERE id = $1;

-- name: ListUnnotifiedTransactions :many
SELECT t.id, t.provider_tx_id, t.amount_vnd, t.attention_reason, t.occurred_at, o.code
FROM bank_transactions t
LEFT JOIN credit_orders o ON o.id = t.order_id
WHERE t.state = 'attention' AND t.attention_notified_at IS NULL
ORDER BY t.created_at
LIMIT sqlc.arg(max_rows)::int;

-- name: MarkTransactionNotified :exec
UPDATE bank_transactions
SET attention_notified_at = sqlc.arg(at)::timestamptz
WHERE id = $1;

-- name: ListAttentionTransactions :many
-- What waits for the owner, newest last. other_credits is what the other
-- transfers of the same order gave.
SELECT t.id, t.amount_vnd, t.attention_reason, t.credits_granted, t.content, t.occurred_at, o.code, o.user_id,
       COALESCE((SELECT sum(x.credits_granted) FROM bank_transactions x WHERE x.order_id = t.order_id AND x.id <> t.id AND x.state <> 'refunded'), 0)::bigint AS other_credits
FROM bank_transactions t
LEFT JOIN credit_orders o ON o.id = t.order_id
WHERE t.state = 'attention'
ORDER BY t.occurred_at, t.created_at;

-- name: GetBankTransactionForUpdate :one
-- Locks the transfer only; the order is a plain read.
SELECT t.state, t.attention_reason, t.owner_note, t.amount_vnd, t.credits_granted, t.occurred_at, t.order_id, o.code, o.user_id
FROM bank_transactions t
LEFT JOIN credit_orders o ON o.id = t.order_id
WHERE t.id = $1
FOR UPDATE OF t;

-- name: FindTransactions :many
-- Of orders with one of the codes; with a user, of the user's orders too, and
-- those that gave the user credits. Newest last.
SELECT t.id, t.occurred_at, t.amount_vnd, t.state, t.credits_granted, o.code
FROM bank_transactions t
LEFT JOIN credit_orders o ON o.id = t.order_id
WHERE o.code = ANY(sqlc.arg(codes)::text[])
   OR o.user_id = sqlc.narg(user_id)::uuid
   OR t.id IN (SELECT e.transaction_id FROM credit_entries e WHERE e.user_id = sqlc.narg(user_id)::uuid)
ORDER BY t.occurred_at, t.created_at;

-- name: CloseBankTransaction :exec
UPDATE bank_transactions
SET state = sqlc.arg(state)::text,
    credits_granted = credits_granted + sqlc.arg(add_credits)::int,
    owner_note = sqlc.arg(note)::text
WHERE id = $1;

-- name: ListTransactionRecipients :many
SELECT user_id, sum(delta)::bigint AS credits
FROM credit_entries
WHERE transaction_id = sqlc.arg(transaction_id)::uuid AND delta > 0
GROUP BY user_id
ORDER BY user_id;

-- name: FindGift :one
SELECT EXISTS (
    SELECT 1 FROM credit_entries
    WHERE user_id = sqlc.arg(user_id)::uuid AND reason = 'grant' AND transaction_id IS NULL
      AND delta = sqlc.arg(credits)::int AND note = sqlc.arg(note)::text
      AND created_at >= sqlc.arg(since)::timestamptz
)::boolean;

-- name: GetMonthReport :one
-- One statement, so that the numbers belong to one moment.
WITH money AS (
    SELECT amount_vnd, credits_granted,
           state = 'refunded' AS refunded,
           (state = 'attention' AND COALESCE(attention_reason, '') = 'possible_repeat') AS doubtful
    FROM bank_transactions
    WHERE occurred_at >= sqlc.arg(since)::timestamptz AND occurred_at < sqlc.arg(until)::timestamptz
      AND state <> 'dismissed'
), requests AS (
    SELECT kind, state, cost_micros FROM ai_requests r WHERE r.month = sqlc.arg(month)
)
SELECT
    (SELECT count(*) FROM money WHERE NOT refunded AND NOT doubtful) AS received,
    (SELECT COALESCE(sum(amount_vnd), 0) FROM money WHERE NOT refunded AND NOT doubtful)::bigint AS received_vnd,
    (SELECT count(*) FROM money WHERE refunded) AS refunded,
    (SELECT COALESCE(sum(amount_vnd), 0) FROM money WHERE refunded)::bigint AS refunded_vnd,
    (SELECT count(*) FROM money WHERE doubtful) AS doubtful,
    (SELECT COALESCE(sum(amount_vnd), 0) FROM money WHERE doubtful)::bigint AS doubtful_vnd,
    (SELECT COALESCE(sum(credits_granted), 0) FROM money WHERE NOT refunded)::bigint AS sold,
    (SELECT COALESCE(sum(delta), 0) FROM credit_entries
     WHERE reason = 'grant' AND transaction_id IS NULL
       AND created_at >= sqlc.arg(since)::timestamptz AND created_at < sqlc.arg(until)::timestamptz)::bigint AS given,
    (SELECT count(*) FROM requests WHERE state = 'spent' AND kind = 'free') AS used_free,
    (SELECT count(*) FROM requests WHERE state = 'spent' AND kind = 'paid') AS used_paid,
    (SELECT count(*) FROM requests WHERE state = 'returned' AND kind <> 'unlimited') AS returned,
    (SELECT COALESCE(sum(cost_micros), 0) FROM requests)::bigint AS cost_micros,
    (SELECT COALESCE(sum(cost_micros), 0) FROM requests WHERE kind <> 'unlimited')::bigint AS credit_cost_micros;
