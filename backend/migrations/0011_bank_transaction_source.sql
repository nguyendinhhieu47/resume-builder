-- +goose Up
-- Who reported a transfer first: SePay's webhook, or its list of transactions
-- (API). Ids are only comparable within one source, so a transfer known from
-- the other one is recognised by its reference, amount, account and order.
-- No unique key on those: some banks reuse short references, and a second real
-- payment must never disappear. See AddBankTransaction in billing's queries.sql.
SET LOCAL lock_timeout = '5s';

ALTER TABLE bank_transactions
    ADD COLUMN IF NOT EXISTS source VARCHAR(10) NOT NULL DEFAULT 'webhook' CHECK (source IN ('webhook', 'api'));
CREATE INDEX IF NOT EXISTS idx_bank_transactions_reference
    ON bank_transactions (reference) WHERE reference <> '';

-- +goose Down
SET LOCAL lock_timeout = '5s';
DROP INDEX IF EXISTS idx_bank_transactions_reference;
ALTER TABLE bank_transactions DROP COLUMN IF EXISTS source;
