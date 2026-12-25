-- +goose Up
-- Prepaid AI credits: balances with their history, requests to EzCV AI, the
-- cost per month, orders and received bank transfers. They are billing's system
-- paths, so they get no policy and no grant to ezcv_user_scope.
-- Money received is whole VND; AI cost is micro-USD (1 USD = 1,000,000).

-- A foreign key to users waits for every running write to it, and later writes
-- wait behind it. Give up after 5 seconds instead: nothing is changed and the
-- migration can be run again. LOCAL: this transaction only.
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS credit_accounts (
    user_id          UUID        PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    free_balance     INT         NOT NULL DEFAULT 0 CHECK (free_balance >= 0),
    paid_balance     INT         NOT NULL DEFAULT 0 CHECK (paid_balance >= 0),
    -- When the free credits were given, or refused for good.
    trial_decided_at TIMESTAMPTZ
);

-- Append-only. The deltas of a user and kind always add up to the balance.
CREATE TABLE IF NOT EXISTS credit_entries (
    id             BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id        UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind           VARCHAR(10) NOT NULL CHECK (kind IN ('free', 'paid')),
    delta          INT         NOT NULL CHECK (delta <> 0),
    reason         VARCHAR(10) NOT NULL CHECK (reason IN ('trial', 'purchase', 'hold', 'return', 'grant', 'refund')),
    order_id       UUID,
    request_id     UUID,
    transaction_id UUID,
    note           TEXT        NOT NULL DEFAULT '',
    created_at     TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_credit_entries_user_id
    ON credit_entries (user_id, id DESC);
-- A request takes its credit once and gives it back once at most.
CREATE UNIQUE INDEX IF NOT EXISTS uq_credit_entries_request
    ON credit_entries (request_id, reason) WHERE request_id IS NOT NULL;

-- No CV text, prompts or answers. Kept without the user after a deletion.
CREATE TABLE IF NOT EXISTS ai_requests (
    id            UUID        PRIMARY KEY,
    user_id       UUID        REFERENCES users(id) ON DELETE SET NULL,
    feature       VARCHAR(10) NOT NULL CHECK (feature IN ('chat', 'assist', 'review')),
    kind          VARCHAR(10) NOT NULL CHECK (kind IN ('free', 'paid', 'unlimited')),
    state         VARCHAR(10) NOT NULL CHECK (state IN ('held', 'spent', 'returned')),
    -- The Vietnam month the cost counts in: that of the hold.
    month         DATE        NOT NULL,
    model         TEXT        NOT NULL,
    input_tokens  INT         NOT NULL DEFAULT 0,
    output_tokens INT         NOT NULL DEFAULT 0,
    cost_micros   BIGINT      NOT NULL DEFAULT 0 CHECK (cost_micros >= 0),
    created_at    TIMESTAMPTZ NOT NULL,
    settled_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_ai_requests_user_id
    ON ai_requests (user_id, settled_at);
CREATE INDEX IF NOT EXISTS idx_ai_requests_held
    ON ai_requests (created_at) WHERE state = 'held';
CREATE INDEX IF NOT EXISTS idx_ai_requests_month
    ON ai_requests (month);

-- One row for everybody, so it is locked last and briefly.
CREATE TABLE IF NOT EXISTS ai_budget_months (
    month                DATE     PRIMARY KEY,
    trial_micros         BIGINT   NOT NULL DEFAULT 0 CHECK (trial_micros >= 0),
    total_micros         BIGINT   NOT NULL DEFAULT 0 CHECK (total_micros >= 0),
    -- The last step the owner was told about, and the total budget it was a step
    -- of: with another one the steps start again.
    alerted_percent      SMALLINT NOT NULL DEFAULT 0,
    alerted_limit_micros BIGINT   NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS credit_orders (
    id         UUID        PRIMARY KEY,
    user_id    UUID        REFERENCES users(id) ON DELETE SET NULL,
    code       VARCHAR(20) NOT NULL UNIQUE,
    pack       VARCHAR(20) NOT NULL,
    price_vnd  BIGINT      NOT NULL CHECK (price_vnd > 0),
    credits    INT         NOT NULL CHECK (credits > 0),
    created_at TIMESTAMPTZ NOT NULL,
    paid_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_credit_orders_user_id
    ON credit_orders (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS bank_transactions (
    id                    UUID        PRIMARY KEY,
    provider              VARCHAR(20) NOT NULL,
    -- Who reported it first: SePay's webhook, or its list of transactions (API).
    source                VARCHAR(10) NOT NULL CHECK (source IN ('webhook', 'api')),
    provider_tx_id        TEXT        NOT NULL,
    -- What the other source reported it under too, once it did.
    other_tx_id           TEXT,
    other_reference       TEXT        NOT NULL DEFAULT '',
    account               TEXT        NOT NULL,
    amount_vnd            BIGINT      NOT NULL,
    content               TEXT        NOT NULL,
    reference             TEXT        NOT NULL DEFAULT '',
    order_id              UUID,
    state                 VARCHAR(10) NOT NULL CHECK (state IN ('credited', 'attention', 'settled', 'refunded', 'dismissed')),
    attention_reason      TEXT,
    credits_granted       INT         NOT NULL DEFAULT 0 CHECK (credits_granted >= 0),
    occurred_at           TIMESTAMPTZ NOT NULL,
    created_at            TIMESTAMPTZ NOT NULL,
    attention_notified_at TIMESTAMPTZ,
    -- Why the owner settled or refunded it.
    owner_note            TEXT        NOT NULL DEFAULT '',
    -- Ids are only comparable within one source. An id that comes back with
    -- other data is another transfer and gets a row for the owner to look at.
    -- What else could be the same transfer is no matter for a unique key: some
    -- banks reuse short references, and a real payment must never disappear.
    UNIQUE (provider, source, provider_tx_id, amount_vnd, reference, account)
);
CREATE INDEX IF NOT EXISTS idx_bank_transactions_other_tx_id
    ON bank_transactions (other_tx_id) WHERE other_tx_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_bank_transactions_reference
    ON bank_transactions (reference) WHERE reference <> '';
CREATE INDEX IF NOT EXISTS idx_bank_transactions_order_id
    ON bank_transactions (order_id) WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_bank_transactions_attention
    ON bank_transactions (created_at) WHERE state = 'attention';

-- Mailboxes that had free credits: a keyed hash, kept after the account is gone.
CREATE TABLE IF NOT EXISTS trial_addresses (
    address_hash TEXT        PRIMARY KEY,
    granted_at   TIMESTAMPTZ NOT NULL
);

-- Same Supabase Data API lockdown as 0003: RLS on, no policies.
ALTER TABLE credit_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_budget_months ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE trial_addresses ENABLE ROW LEVEL SECURITY;

-- +goose Down
SET LOCAL lock_timeout = '5s';
DROP TABLE IF EXISTS trial_addresses;
DROP TABLE IF EXISTS bank_transactions;
DROP TABLE IF EXISTS credit_orders;
DROP TABLE IF EXISTS ai_budget_months;
DROP TABLE IF EXISTS ai_requests;
DROP TABLE IF EXISTS credit_entries;
DROP TABLE IF EXISTS credit_accounts;
