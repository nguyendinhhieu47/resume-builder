# Prepaid AI Credits Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** People buy prepaid credits by bank transfer and spend one per request to EzCV AI, with the owner's AI cost capped.

**Architecture:** A new Go module `billing` owns credits, budgets, orders and bank transactions. The `ai` module gains a provider `ezcv` that uses the owner's key and a `CreditGuard` port (hold, then settle); `wiring/app` connects the two. The Next.js app reads balance, packs and orders through `apiClient`.

**Tech Stack:** Go 1.25, chi, pgx, sqlc 1.29, goose, PostgreSQL 17; Next.js 16, React 19, Zod 4, next-intl, React Aria Components, CSS Modules. SePay webhook and QR image, Gemini.

**Spec:** `docs/superpowers/specs/2026-12-25-ai-credits-design.md`

## Global Constraints

- Follow `backend/AGENTS.md` and `frontend/AGENTS.md`. Outbound HTTP outside transactions; no background goroutines. `domain` and `app` never import `internal/platform/**`, `net/http`, pgx or chi; modules never import each other.
- Packs: `small` 25,000đ/30, `medium` 59,000đ/80, `large` 99,000đ/150. Free credits: 3. Money is integer VND, AI cost integer micro-USD (1 USD = 1,000,000).
- One request holds 1 credit and reserves 20,000 micro-USD. Budgets per calendar month in `Asia/Ho_Chi_Minh`: trial 5 USD, total 50 USD.
- The owner's AI key is sent only for provider `ezcv`, only with the configured model.
- Balances never go below zero and always equal the sum of their history.
- Never store or log CV text, prompts or AI answers in billing. Bank transfer content and email addresses never appear in logs.
- Migration 0010 is additive and idempotent; new tables have RLS enabled, no policy, no grant to `ezcv_user_scope`.
- User-facing text in all six locales (vi, en, zh-CN, zh-TW, ja, ko), at parity. Vietnamese says "bạn", is plain, calls the unit "lượt".
- UI in the Material 3 style: components from `src/components/`, `--md-sys-*` tokens only, 48px touch targets, WCAG 2.2 AA, no clipped text from 390px.
- Work only inside this worktree. Never push. Never use `git stash`.

## Review Focus

1. The browser disconnects or Stop is pressed: the credit must still be settled although the request context is cancelled (Tasks 1 and 2).
2. The bank strips spaces, adds its own text around the order code or changes its case (Task 3).
3. The same transfer arrives by webhook and by reconciliation at the same moment (Task 3).
4. A person pays, closes the tab, and returns on another device: the balance is right and the order says paid (Tasks 3 and 6).
5. Two editor tabs with one credit left: one works, the other shows "hết lượt" and keeps what was typed (Tasks 1 and 5).

---

### Task 1: Credits and budgets

**Files:**
- Create: `backend/migrations/0010_ai_credits.sql`, `backend/internal/modules/billing/{domain/{credits.go,packs.go,ports.go},app/{service.go,credits.go},infra/{queries.sql,credit_repo.go,address_hasher.go},delivery/http/{handler.go,routes.go}}`, sqlc config entry, tests
- Modify: `platform/config/config.go`, `wiring/app/app.go`

**Interfaces:**
- Produces, migration 0010 (whole schema for this plan):
  - `credit_accounts(user_id PK FK users CASCADE, free_balance INT >= 0, paid_balance INT >= 0, trial_decided_at TIMESTAMPTZ NULL)`
  - `credit_entries(id, user_id FK CASCADE, kind 'free'|'paid', delta INT <> 0, reason 'trial'|'purchase'|'hold'|'return'|'grant'|'refund', order_id, request_id, transaction_id UUID NULL, note TEXT, created_at)`
  - `ai_requests(id, user_id FK SET NULL, feature 'chat'|'assist'|'review', kind 'free'|'paid'|'unlimited', state 'held'|'spent'|'returned', month DATE, model, input_tokens, output_tokens, cost_micros BIGINT, created_at, settled_at)`
  - `ai_budget_months(month DATE PK, trial_micros BIGINT, total_micros BIGINT, alerted_percent SMALLINT DEFAULT 0)`
  - `credit_orders(id, user_id FK SET NULL, code UNIQUE, pack, price_vnd, credits, created_at, paid_at NULL)`
  - `bank_transactions(id, provider, provider_tx_id, account, amount_vnd, content, reference, order_id NULL, state 'credited'|'attention'|'settled'|'refunded', attention_reason NULL, credits_granted INT, occurred_at, created_at, attention_notified_at NULL, UNIQUE(provider, provider_tx_id))`
  - `trial_addresses(address_hash TEXT PK, granted_at)`
- Produces, domain:

```go
type Feature string // FeatureChat, FeatureAssist, FeatureReview
type AccountStatus struct { Registered, EmailConfirmed bool; Email string }
type Accounts interface { Status(ctx context.Context, userID uuid.UUID) (AccountStatus, error) }
type Balance struct { Free, Paid int }
type Usage struct { InputTokens, OutputTokens int; CostMicros int64 }
```

- Produces, app: `Hold(ctx, userID, Feature) (requestID uuid.UUID, err error)`; `Settle(ctx, requestID, delivered bool, Usage) error`, idempotent; `Overview(ctx, userID, clientIP) (Overview, error)`; `ReleaseStale(ctx, now) (int64, error)`.
- Produces, HTTP: `GET /api/v1/billing/credits` → `{available, reason, free, paid, next: "free"|"paid"|null, trialExhausted, resumesAt, unlimited}`. `available` says whether EzCV AI can be used now; `reason` is null or one of the error codes below. History: `GET /api/v1/billing/history?cursor=`.
- Produces, error codes: `REGISTRATION_REQUIRED`, `EMAIL_NOT_VERIFIED` (403), `CREDITS_EXHAUSTED` (402), `AI_BUDGET_REACHED` (503, meta `resumesAt`), `AI_PAUSED_TODAY` (429, meta `resumesAt`), `AI_NOT_CONFIGURED` (503).
- Produces, config: `EZCV_AI_MODEL` (`gemini-3.5-flash-lite`), `EZCV_AI_INPUT_USD_PER_MTOK` (0.30), `EZCV_AI_OUTPUT_USD_PER_MTOK` (2.50), `EZCV_AI_TRIAL_BUDGET_USD` (5), `EZCV_AI_TOTAL_BUDGET_USD` (50), `EZCV_AI_UNLIMITED` (false).

- [ ] **Step 1: Failing app tests** for every row of the spec's "who may use" table, free before paid, trial budget reached (free skipped, paid used, `trialExhausted` true), total budget reached, unlimited (guest allowed, no balance touched, total budget still counts), the 10th return of a day accepted and an 11th hold refused until Vietnam midnight.
- [ ] **Step 2: Implement `Hold`** in one transaction: lock the account row; add the reservation to the month with a conditional `UPDATE ... WHERE total_micros + reserve <= limit`; take the credit; write entry and request. **`Settle`**: only from `held`; replaces the reservation with the real cost in the month of the hold (the reservation stays when usage is zero), returns the credit if not delivered. It must work when the caller's context is cancelled: detach with `context.WithoutCancel` and a 5-second timeout.
- [ ] **Step 3: Integration tests.** 20 parallel holds with 1 credit: exactly 1 succeeds. Two parallel settles of one request change the balance once. Balance equals the sum of entries after 200 random operations. A hold older than 15 minutes is returned by `Overview` and by `ReleaseStale`, once.
- [ ] **Step 4: Failing tests, then implement the free credits.** Given on the first `Overview` or `Hold` of a confirmed account without a decision; `trial_decided_at` is set also when the address was used before. Address key: HMAC-SHA256 with a key derived from the JWT secret and `"ezcv/trial-address/v1"`, over the lower-cased address without `+tag`, without dots for `gmail.com` and `googlemail.com` (treated as one). More than 3 grants a day from one IP: nothing is given and nothing decided, so a later visit can succeed.
- [ ] **Step 5:** `go vet ./... && go test ./...`, integration tests for `./migrations/... ./internal/modules/billing/... ./internal/wiring/...`, lint, commit.

### Task 2: EzCV AI in the `ai` module

**Files:**
- Modify: `ai/app/{provider.go,service.go,agent.go,review.go}`, `ai/domain/{assistant.go,chat.go}`, `ai/infra/gateway.go`, `ai/delivery/http/handler.go`, `ai/delivery/mcp/tools.go`, `wiring/app/app.go`, tests
- Create: `ai/domain/credits.go`, `ai/app/meter.go`, tests

**Interfaces:**
- Consumes: `Hold`, `Settle` (Task 1) through an adapter in `wiring/app`.
- Produces, domain:

```go
type CreditGuard interface {
	Hold(ctx context.Context, userID uuid.UUID, feature string) (uuid.UUID, error)
	Settle(ctx context.Context, requestID uuid.UUID, delivered bool, usage TokenUsage, costMicros int64) error
}
```

- Every gateway method takes a maximum output and returns `TokenUsage`. `AssistCommand`, `ChatCommand`, `ReviewCommand` gain `UserID`.
- SSE: a new event `{"type":"credit","outcome":"spent"|"returned"}` before `done` or `error` for `ezcv`; `error` events gain `code`. Assist and review responses gain `credit` likewise; review `mode` gains no new value.
- Produces, error codes: `API_KEY_REQUIRED` (422), `AI_FAILED` (502), `AI_INPUT_TOO_LARGE` (422).

- [ ] **Step 1: Failing provider tests.** `openai` and `gemini` without a client key → `API_KEY_REQUIRED`, whatever model or base URL is sent; the owner's key appears in no request for any provider but `ezcv` (assert on the outgoing headers in a gateway test); `ezcv` ignores client model, key and base URL, and uses Gemini, or OpenAI `gpt-4o-mini` when only that key is set; `ollama` with the admin address works as before; empty provider stays `builtin`; MCP never reaches `ezcv`.
- [ ] **Step 2: Failing meter tests, then implement `meter.go`.** Input estimate is bytes/2 tokens; maximum output is 4,096 tokens; a call that could take the request over 20,000 micro-USD is not made; cost uses reported tokens (output includes thinking), or the worst case when none are reported.
- [ ] **Step 3: Bound the input before `Hold`:** the serialised first call, tools included, at most 48,000 bytes. Shorten oldest messages, then attachments, then the job description, on rune boundaries; if the CV alone does not fit → `AI_INPUT_TOO_LARGE`, no credit taken.
- [ ] **Step 4: Failing outcome tests, then implement.** Chat: failure before anything usable → `returned`, error `AI_FAILED`, no canned text; proposal, then failure → `spent`; cancelled before the first proposal or text → `returned`, after → `spent`; empty answer → `returned`. Reaching the cost limit with proposals finishes normally. Assist and review: `spent` exactly when a usable result is written. Hold errors are ordinary JSON errors with their status, sent before the stream opens. `Settle` runs before the handler returns, also on panic.
- [ ] **Step 5: Template suggestions stop inventing results:** in `SynthesizeHeuristic` and `runBuiltinChatFallback` every made-up figure or claim of an outcome becomes a blank such as `[X%]`; a test fails on any digit in the output that is not in the input.
- [ ] **Step 6:** Other providers keep their behaviour, including the fallback to templates. Verification as Task 1 for `ai` and `wiring`, commit.

### Task 3: Orders and received money

**Files:**
- Create: `billing/domain/{orders.go,payment.go}`, `billing/app/{orders.go,payments.go,reconcile.go}`, `billing/infra/{order_repo.go,sepay/{webhook.go,client.go}}`, `billing/delivery/http/{order_handler.go,webhook_handler.go}`, tests
- Modify: config, `wiring/app/app.go`, `wiring/maintenance/maintenance.go`

**Interfaces:**
- Consumes: Task 1's tables; the account plan's mail sender in `internal/platform/mail`.
- Produces, HTTP: `GET /billing/packs` (public) → `{selling, resumesAt, supportEmail, packs:[{id, priceVnd, credits}]}`; `POST /billing/orders` `{pack}` → order; `GET /billing/orders/{id}` (owner only, else 404) → `{id, code, pack, priceVnd, credits, state: "waiting"|"paid"|"short"|"expired", receivedVnd, missingVnd, expiresAt, creditsGranted, bank: {name, account, holder, qrUrl}, supportEmail}`; `POST /billing/webhooks/sepay`.
- Produces, app: `HandleTransfer(ctx, Transfer) error`, `Reconcile(ctx, now) (int, error)`, `NotifyAttention(ctx) (int, error)`, `AlertBudget(ctx, now) error`.
- Produces, config: `SEPAY_WEBHOOK_SECRET`, `PAYMENT_BANK`, `PAYMENT_ACCOUNT`, `PAYMENT_HOLDER`, optional `SEPAY_API_TOKEN`. The first four together or none, else a startup error. `selling` also needs a configured AI key, email service and `SUPPORT_EMAIL`.
- Produces, error codes: `SALES_CLOSED` (503), `PACK_UNKNOWN` (422).

- [ ] **Step 1: Failing code tests.** A code is `EZCV` + 8 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`. It is found in `EZCV7K2M9PQR`, `ezcv 7k2m 9pqr`, `CT DEN:123 EZCV7K2M9PQR-CHUYEN TIEN`, `EZCV7K2M9PQRchuyentien`; with two codes in one text the known one wins; none in `EZCV123`.
- [ ] **Step 2: Failing tests, one per rule** in the spec's "Rules for received money", then implement `HandleTransfer`: one transaction that inserts the bank transaction (conflict → already handled, success), locks the order, credits, writes entries. Outgoing transfers and other accounts are acknowledged and ignored.
- [ ] **Step 3: Webhook.** Signature over `{timestamp}.{raw body}`, header `X-SePay-Signature: sha256=<hex>`, constant-time compare, timestamp at most 24 hours old and 5 minutes ahead; body at most 64 KB; wrong or missing → 401. Success is 200 with `{"success": true}`; a storage failure is 500 so SePay retries. No user session, no per-IP limit that could block SePay. `subAccount` and `code` may be null.
- [ ] **Step 4: Attention mail** to `SUPPORT_EMAIL` after the commit, best effort, with amount, reason, transaction id and order code; `attention_notified_at` is set on success, and maintenance sends the missing ones. Budget mail at 50, 80 and 100 percent is sent by maintenance, once per step and month; reaching 100 also logs an error at once.
- [ ] **Step 5: Reconciliation.** `GET https://my.sepay.vn/userapi/transactions/list` with `Authorization: Bearer`, `account_number` and `transaction_date_min` three days back; amounts are strings such as `"25000.00"`. Skips a transfer whose id is stored, or whose non-empty reference, amount and account are. Test with `httptest`, including a wrong shape: an error, nothing credited.
- [ ] **Step 6: Orders.** An unpaid order for the same pack under 30 minutes old is reused; at most 20 new orders per user per day. QR: `https://vietqr.app/img` with `acc`, `bank`, `amount`, `des`, `template=qronly`, values escaped.
- [ ] **Step 7: Integration tests.** One notification delivered 10 times in parallel credits once; webhook and reconciliation at once credit once; two transfers for one order credit twice. Maintenance reports `staleHoldsReturned`, `transfersRecovered`, `attentionMailsSent`. Verification, commit.

### Task 4: Owner's commands

**Files:**
- Create: `backend/cmd/ezcv/credits.go` and test, `billing/app/admin.go` and test
- Modify: `cmd/ezcv/main.go`

**Interfaces:**
- Produces: `ezcv credits unmatched`; `ezcv credits grant --email E --credits N --note T [--transaction ID]`; `ezcv credits refund --transaction ID --note T`; `ezcv credits report [--month YYYY-MM]`.

- [ ] **Step 1: Failing tests, then implement.** A transaction can be settled or refunded once; refund takes back at most the paid credits still there and prints how many; unknown address, zero or negative credits and a missing note are refused with exit code 2 and change nothing; a grant above 1,000 credits needs `--yes`.
- [ ] **Step 2: Report** per month: received, sold, used, returned, AI cost in USD, average cost per spent credit. Output is aligned text in English like the other commands.
- [ ] **Step 3:** Verification, commit.

### Task 5: EzCV AI in the editor

**Files:**
- Create: `frontend/src/contracts/billing.contract.ts`, `src/features/ai-credits/{index.ts,hooks/use-credits.ts,lib/{ai-provider.ts,ai-errors.ts},components/{credit-badge,credits-empty,ai-data-notice}.tsx}`, tests
- Modify: `use-ai-assistant.ts`, `ai-assistant-panel.tsx`, `ai-composer.tsx`, `ats-live-analyzer.tsx`, `cover-letter-workbench.tsx`, messages

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces: `useCredits()` → `{overview, refresh}`, refetched on focus and after each request, shared between tabs by broadcast; `resolveProvider(saved: string | undefined, overview): AiProvider`; `aiErrorKey(code: string): string`.

- [ ] **Step 1: Failing tests.** `resolveProvider`: a saved choice always wins; without one, `ezcv` for registered people when it is configured, else `builtin`. A saved `openai` or `gemini` without a key in memory shows that a key is needed, and offers EzCV AI. `aiErrorKey` covers every code of Tasks 1 and 2, in all six locales.
- [ ] **Step 2: Selector and composer.** Order: "AI của EzCV" with "Còn {n} lượt" and whether free or paid is next, "Gợi ý theo mẫu (không phải AI)", own-key options. No key, model or address fields for EzCV AI. Guests see it with "Đăng ký để nhận 3 lượt miễn phí"; unconfirmed people see "Xác nhận email".
- [ ] **Step 3: Failures** say in the person's language what happened and whether the credit was used. When a send is refused before it starts, the text returns to the composer. At zero: "Mua thêm lượt" to `/pricing?from=<here>`. Stop shows the same credit outcome after the next overview.
- [ ] **Step 4: Review** runs only on a press for `ezcv` and says it uses 1 lượt. **Cover letter:** a failure of `ezcv` changes nothing in the letter; the canned English fallback stays only for the template option and only when it is what the person chose.
- [ ] **Step 5:** The data notice shows once per account before the first use, and does not block sending. `npm run lint && npm run typecheck && npm test && npm run build`, browser check at 390px and 1280px in light and dark, commit.

### Task 6: Pricing, buying and history

**Files:**
- Create: `frontend/src/app/(editorial)/pricing/page.tsx`, `src/app/(workspace)/settings/credits/{page.tsx,orders/[id]/page.tsx}`, `src/features/ai-credits/components/{pack-list,order-view,credits-view,credit-history}.tsx` with CSS, tests
- Modify: header, footer, avatar menu, `proxy.ts` (registered only for `/settings/credits`), sitemap, messages, metadata

**Interfaces:**
- Consumes: Tasks 1, 3 and 5.

- [ ] **Step 1: `/pricing`** as the spec lists it. Prices come from the API and are formatted per locale in đồng. Signed out → sign up and come back; unconfirmed → `/verify-email`. When the API is unreachable the page still shows what is free and says prices cannot be loaded. "Hiện chưa mua được lượt." when `selling` is false.
- [ ] **Step 2: Failing test, then implement the order polling:** every 4 seconds while the tab is visible and the order waits, every 15 seconds after 5 minutes, stop at a final state; one check on focus, also after expiry.
- [ ] **Step 3: Order page** as sketched. Copy buttons confirm to screen readers too; the amount is copied without separators; the QR has a text alternative and a save link; if its image fails, the details remain and say so. `paid` announces the credits, refreshes the balance in all tabs and links back to the `from` address, which must be a same-origin path.
- [ ] **Step 4: `/settings/credits`:** free and paid balance, packs, history with purchases and use in plain words, newest first, "Xem thêm".
- [ ] **Step 5:** Checks of Task 5 Step 5, commit.

### Task 7: Honest copy and account deletion

**Files:**
- Modify: `frontend/src/i18n/messages/*/editorial.json`, home page, account deletion dialog, blog or help texts that name "Tích hợp sẵn", `backend/internal/modules/identity` only if the dialog needs a number it cannot get from `/billing/credits`

- [ ] **Step 1:** Home page: AI by EzCV as an optional paid extra; the third-party sentence gains the exception that a request to EzCV AI sends the CV content in it to Google Gemini. Search all six locales for claims the change makes untrue.
- [ ] **Step 2:** The deletion dialog names the paid credits that will be lost, only when there are any.
- [ ] **Step 3:** Checks of Task 5 Step 5, commit.

### Task 8: Documentation and end-to-end check

**Files:**
- Modify: `docs/01-product-overview.md`, `docs/03-core-flows.md`, `docs/04-data-and-api.md`, `docs/05-dev-and-deploy.md`, `.env*.example`, `compose*.yml`, `deploy/vercel/firewall-rules.sh`

- [ ] **Step 1: Documents** in Vietnamese: flows, tables, endpoints, settings, the four commands with examples, and the owner's setup from the spec in order. SePay: HMAC signing, retry on errors on, payment code prefix `EZCV` with 8 letters or digits.
- [ ] **Step 2: Firewall:** the webhook path must never be challenged or rate limited by browser rules.
- [ ] **Step 3: End-to-end** on a local stack with a stub AI server and a script that signs simulated notifications (kept in `backend/scripts` or as a test helper, refusing any address but localhost): buy, spend, run out, AI failure, underpayment, late payment, budget reached; phone and desktop, Vietnamese and English. Record what was run and seen. Fix what is broken.
- [ ] **Step 4:** Full backend and frontend verification, commit.
