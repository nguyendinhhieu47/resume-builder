# EzCV Golang Backend — Coding Rules (DDD + Clean Architecture + UoW)

## 1. Directory Layout & Strict Dependency Direction

Dependencies point strictly inward: `delivery/http` -> `app` -> `domain` <- `infra`.

```text
backend/
├── api/index.go                         # Go function handler (package handler) around app.New; NOT used by Vercel Services (see §7)
├── cmd/ezcv/                            # Single binary: `ezcv api | migrate up | migrate status | credits | healthcheck | version`
│   ├── main.go                          # Subcommand dispatch (unknown command -> exit 2 with usage)
│   └── api.go                           # Process lifecycle ONLY (signals, http.Server, graceful shutdown) around app.New
├── sqlc.yaml                            # Per-module sqlc configuration (schema -> infra/sqlcgen)
├── internal/
│   ├── shared/                          # Pure Go Shared Kernel (NO net/http, pgx, or OS env imports)
│   │   ├── auth/                        # Principal + context helpers (WithPrincipal, UserIDFromContext, HasScope...)
│   │   ├── errs/                        # Domain/App error taxonomy (Validation, NotFound, Conflict, Forbidden...)
│   │   ├── netguard/                    # IsBlockedIP: private/loopback/metadata ranges (SSRF checks)
│   │   └── uow/                         # UnitOfWork interface (WithinTransaction / WithinUserTransaction) + Noop test helper
│   ├── platform/                        # Shared technical infrastructure
│   │   ├── config/                      # Centralized env loading & startup validation
│   │   ├── postgres/                    # DBTX, TxManager (pgx.Tx + SAVEPOINT + per-user RLS scope), Executor(ctx, pool)
│   │   │   └── pgtest/                  # Integration-test harness: pgtest.New(t) -> fresh migrated database
│   │   ├── buildinfo/                   # Version/Commit/BuiltAt injected with -ldflags -X
│   │   ├── httpx/                       # DecodeJSON (2MB MaxBytesReader), WriteJSON, WriteError ({code,message,traceId}), TraceID
│   │   ├── mcpx/                        # What the MCP tools of every module share: RequireScope, ClientName
│   │   ├── mail/                        # Transports (Resend, SMTP) and mail.Page, the one look of every email; modules write only the words
│   │   └── middleware/                  # JWT RequireAuth, StructuredLogger (log/slog, failures only), CORS
│   ├── wiring/                          # Cross-module assembly outside cmd/ (app, mcpserver, maintenance)
│   │   └── app/                         # Composition Root: app.New(ctx, cfg, logger) -> pool, repos, services, router
│   ├── archtest/                        # go test enforcing the dependency rules below
│   └── modules/<context>/               # Bounded Contexts (identity, document, tracker, agentaccess, ai, billing)
│       ├── contract/                    # The ONLY package other modules may import (aliases/forwarders over domain)
│       ├── domain/                      # Aggregates, Value Objects, Invariants, Repository/Gateway interfaces
│       ├── app/                         # Application Services (Use Cases) orchestrating domain + uow.UnitOfWork
│       ├── infra/                       # Postgres repos (queries.sql + sqlcgen/ + postgres_repo.go) & external gateways
│       └── delivery/                    # Request/Response DTOs + Chi HTTP handlers & MCP tools
├── migrations/                          # goose SQL migrations (embedded), applied with `ezcv migrate up`
└── scripts/                             # Developer tools run with `go run`, not in the binary (sepay-notify: plays SePay on localhost)
```

### Dependency Rules (enforced by `internal/archtest`, part of `go test ./...`)
1. `internal/platform/**` and `internal/shared/**` never import `internal/modules/**` or `internal/wiring/**`.
2. `internal/modules/X/**` never imports `internal/modules/Y/**` except `internal/modules/Y/contract`.
3. `internal/modules/*/{domain,app}` never import `internal/platform/**`, `net/http`, `github.com/jackc/pgx/**` or `github.com/go-chi/**` (read the caller via `shared/auth`, not `platform/middleware`).
4. `internal/modules/*/contract` imports only its own module's `domain`, `internal/shared/**` and the standard library.
5. `cmd/**`, `api/**` and `internal/wiring/**` are unrestricted.
6. No module imports `internal/wiring/**`.
7. Inside a module, `domain` imports no other layer, `app` and `infra` only `domain` and `contract`, and `delivery` never `infra`.
8. `internal/modules/*/{domain,app}` never import `os`, `database/sql` or `net/smtp`.

Rules 6 to 8 leave tests out.

### Serverless Entrypoint (Vercel Go runtime)
- `cmd/ezcv api` (what Vercel runs) and `api/index.go` share `wiring/app.New`; add routes and dependencies there only, never in either entrypoint.
- `app.New` must stay cold-start safe: one `ConnectWithRetry` with its default attempts, migrations only when `cfg.AutoMigrate`, and no goroutines, tickers or background loops (instances freeze between requests and scale to zero). Scheduled work goes through `POST /api/v1/internal/jobs/maintenance`.
- The runtime builds every non-test `.go` file in `api/` as its own function: keep `api/` to `index.go` and its tests.
- Package-level state is per instance: compile heavy things lazily (as `document/domain` does with its JSON Schemas), never in `init()`.

### Layer Prohibitions
- **`domain/`**: Pure Go business rules and consumer/domain interfaces. NEVER import `pgx`, `chi`, `net/http`, `os`, or add HTTP-specific coupling.
- **`app/`**: Coordinates domain methods and `uow.UnitOfWork`. NEVER import `pgx`, `sql`, or `net/http`.
- **`infra/`**: Implements `domain` interfaces (`var _ domain.XRepository = (*PostgresXRepo)(nil)`). Each DB-backed module owns `infra/queries.sql` and its generated `infra/sqlcgen/` package (configured in `backend/sqlc.yaml`). Write SQL in `queries.sql`, regenerate with `sqlc generate`, and never hand-edit `sqlcgen/` or put business validation in `infra/`.
- **`delivery/http/`**: Owns JSON wire contracts (`camelCase` tags) via explicit `*Request` and `*DTO` structs. NEVER decode request JSON directly into `domain` aggregates or serialize `domain` structs raw without a DTO mapper.

## 2. Transaction & Concurrency Rules (Unit of Work)

- **Atomic Writes**: Any use case performing multiple writes or a Read-Modify-Write cycle MUST execute inside `s.uow.WithinTransaction(ctx, func(txCtx context.Context) error { ... })`.
- **User Scope (Row-Level Security)**: Every user-facing use case of a user-owned module (document, tracker, agentaccess), reads included, runs inside `s.uow.WithinUserTransaction(ctx, userID, fn)` (or the `uow.InUserTransaction` helper for single-value results). `TxManager` then runs `SET LOCAL ROLE ezcv_user_scope` and `set_config('app.user_id', ..., true)`, so the Postgres policies from migration `0007` hide and protect every other user's rows on `users`, `documents`, `document_versions`, `job_applications`, `agent_tokens`, `agent_audit_logs`. Both settings are transaction-local, which keeps them safe on the Supabase transaction pooler. Nested calls reuse the transaction via `SAVEPOINT` and must carry the same user (a different user, or a user scope inside an unscoped transaction, is an error); `WithinTransaction` nested inside a user scope stays scoped. The user-keyed repository queries keep their `user_id` filters: RLS is defence in depth, not a replacement.
- **System Paths Stay Unscoped**: identity (login, refresh tokens, guest merge/`TransferOwnership`), the public share read, agent token authentication (`AuthenticateToken`, `RecordClientName`), rate limits, idempotency keys, everything in billing and the maintenance job use `WithinTransaction` or the pool directly and run as the table owner, which bypasses RLS (no `FORCE ROW LEVEL SECURITY`). Never grant `ezcv_user_scope` on their tables (`refresh_tokens`, `rate_limit_counters`, `idempotency_keys`, `email_challenges`, `former_usernames`, and billing's `credit_accounts`, `credit_entries`, `ai_requests`, `ai_budget_months`, `credit_orders`, `bank_transactions`, `trial_addresses`); a new user-owned table needs its own grant and policy in a migration.
- **Context Propagation**: Inside `WithinTransaction` / `WithinUserTransaction`, ALWAYS pass `txCtx` (never the outer `ctx`) to every repository method.
- **Repository Executor**: Every Postgres repository query MUST obtain its queries via `sqlcgen.New(postgres.Executor(ctx, r.pool))` instead of passing `r.pool` directly so active transactions and nested `SAVEPOINT`s enlist automatically.
- **Row-Level Locking**: Partial updates (`PATCH`) on mutable aggregates MUST call `GetByIDForUpdate` (`SELECT ... FOR UPDATE`) inside `WithinTransaction` to prevent Lost Update race conditions.
- **Keep Transactions Short**: Run CPU-intensive work (`bcrypt` password hashing) and external network calls (LLM/HTTP gateways) **outside** `WithinTransaction` so DB locks are held minimally.

## 3. Error Handling, Security & Observability

- **Domain Errors Only**: Return `*errs.Error` (`errs.Validation`, `errs.Unauthorized`, `errs.Forbidden`, `errs.NotFound`, `errs.Conflict`, `errs.Internal`).
- **Infra Error Mapping**: In `infra/`, map `pgx.ErrNoRows` -> `errs.NotFound(...)` and `postgres.IsUniqueViolation(err)` -> `errs.Conflict(...)`. Wrap unexpected DB/IO failures with `errs.Internal(code, safeClientMsg, err)`.
- **Zero Error Leakage**: NEVER send raw `err.Error()` from `pgx` or upstream services to clients. Always render errors via `httpx.WriteError(w, r, err)` (which logs `500` causes via `log/slog`). Error bodies are `{code, message, traceId}`; `traceId` is `x-vercel-id` when present, else the chi request id.
- **Safe Payloads & Outbound Calls**:
  - Always decode JSON via `httpx.DecodeJSON` or `httpx.DecodeOptionalJSON` (`2MB` `http.MaxBytesReader`).
  - Read env vars ONLY in `internal/platform/config` (never call `os.Getenv` in handlers/services).
  - Validate user-supplied URLs against private/loopback/metadata IPs (SSRF) and escape path/query params (`url.PathEscape` / `url.QueryEscape`).
- **Session Check**: `RequireAuthWithUserCheck` refuses a deleted user and any token issued before `users.sessions_valid_after` (moved by password reset, password change and "sign out other devices"); `RequireAgentAuth` applies the same to access tokens on `/mcp`. `wiring/app` caches the answer 30 s per instance (`checkSessions`). A route that changes the account or creates something that outlives the session (the account endpoints, `POST /me/tokens`, `POST /agent/pairings`) takes the uncached `loadSessions`; the exception is `POST /auth/email/verification/send` and `/confirm`, which use the cached `requireAuth` (`identity/delivery/http/handler.go`). A write that ends or replaces sessions also re-checks on the locked user row.
- **Logging**: Use structured `log/slog` (`slog.InfoContext` / `slog.ErrorContext`), never `fmt.Println` or `log.Printf`. `StructuredLogger` logs successful requests at Debug and each failure (status >= 400) as one `request failed` line (WARN 4xx / ERROR 5xx) with `traceId`, `status`, `method`, `route`, `durationMs`.

## 4. Adding a New Feature / Bounded Context

1. Define Aggregate Root, invariants, and Repository interface in `internal/modules/<ctx>/domain/`.
2. Implement Use Case in `internal/modules/<ctx>/app/service.go` (injecting `uow.UnitOfWork` + domain ports).
3. Implement SQL adapter in `internal/modules/<ctx>/infra/`: add queries to `queries.sql`, wire into `backend/sqlc.yaml`, generate `infra/sqlcgen/`, call `sqlcgen.New(postgres.Executor(ctx, r.pool))` in `postgres_repo.go`, and return non-nil empty slices (`make([]T, 0)`).
4. Create DTOs + `chi` handlers in `internal/modules/<ctx>/delivery/http/`.
5. Wire dependencies in `internal/wiring/app/app.go`.
6. Write unit tests in `app/*_test.go` using in-memory mocks + `uow.Noop{}` (or a rollback-recording mock `UnitOfWork`; see `app/user_scope_test.go` for asserting the user scope).

## 5. Database Migrations (goose)

- Files live in `migrations/` as `NNNN_name.sql` with `-- +goose Up` / `-- +goose Down` sections; wrap `DO $$ ... $$` blocks in `-- +goose StatementBegin` / `-- +goose StatementEnd`. Take the next free number; never edit or renumber a migration that has been applied anywhere.
- Statements stay idempotent (`IF NOT EXISTS`, guarded `DO` blocks): databases created before goose have the 0001-0003 schema but no `goose_db_version` table.
- Expand/contract: never drop or rename a column/table in the same migration that the deployed code stops reading it.
- Roles are cluster-wide: guard `CREATE ROLE` / `GRANT role` against concurrent creation (see `0007`) and never drop a shared role in a Down section. The migrating user must be the user the API connects as (on Supabase both are `postgres`), because `0007` grants it `ezcv_user_scope`.
- Apply with `ezcv migrate up` (CI `migrate.yml`, run by hand on the PR branch before merging because Vercel auto-promotes `main`; compose `migrate` service locally). It reads only `APP_ENV` and the database URLs (`config.LoadDatabase`), connects with `DATABASE_DIRECT_URL` when set, else `DATABASE_URL`, and holds a Postgres advisory lock. `ezcv api` migrates on startup only when `AUTO_MIGRATE=true` (default `false`).
- Postgres-backed tests carry `//go:build integration` and get a fresh migrated database from `pgtest.New(t)` (needs Docker).

## 6. Mandatory Verification Before Completion

```bash
cd backend
go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.29.0 generate   # Whenever queries.sql or migrations/*.sql change
go vet ./...
go test ./...
go test -tags=integration ./...                              # Whenever SQL or migrations change (needs Docker)
go build ./...
```
If Docker containers are running, rebuild and verify health (`docker compose up --build -d backend` -> `GET /api/v1/health`).

## 7. Deployment (Vercel Services)

- The root `vercel.json` runs this module as the Go service `backend` on the Go server preset: `buildCommand` builds `./cmd/ezcv` into `$VERCEL_OUTPUT_FILE` with `-X main.defaultCommand=api`, because Vercel starts the binary without arguments and expects it to listen on `$PORT`. Vercel Services do not use the `api/index.go` function handler (pointing the entrypoint at it fails with `exec format error`). The `Dockerfile` stays maintained for local compose and as the container fallback. See `docs/05-dev-and-deploy.md` section 6 for the guide and the owner verification gate.
- Instances scale to zero and run concurrently: never rely on in-process state across requests (rate limits, idempotency and maintenance state live in Postgres). A per-instance cache is allowed only as an optimisation with a bounded TTL.
- Migrate first, then deploy. A new app version that needs a migration (for example `0008` idempotency keys) must not serve traffic before it is applied.
- Production env: `TRUST_PROXY_HEADERS=true` (on both services), `ALLOWED_ORIGINS` (extra origins beyond same-origin requests, which `OriginGuard` always accepts; replaces the default list), `CRON_SECRET` (>= 16 chars, startup fails without it in staging/production) and `DATABASE_URL` on the Supabase transaction pooler. The API must connect as the role that ran the migrations (`0007` grants `ezcv_user_scope` to it).
- Cron and schedule times are UTC.
