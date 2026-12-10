# EzCV Golang Backend — Coding Rules (DDD + Clean Architecture + UoW)

## 1. Directory Layout & Strict Dependency Direction

Dependencies point strictly inward: `delivery/http` -> `app` -> `domain` <- `infra`.

```text
backend/
├── cmd/api/main.go                      # Composition Root ONLY (DI wiring, router, server lifecycle)
├── sqlc.yaml                            # Per-module sqlc configuration (schema -> infra/sqlcgen)
├── internal/
│   ├── shared/                          # Pure Go Shared Kernel (NO net/http, pgx, or OS env imports)
│   │   ├── errs/                        # Domain/App error taxonomy (Validation, NotFound, Conflict, Forbidden...)
│   │   └── uow/                         # UnitOfWork interface + Noop test helper
│   ├── platform/                        # Shared technical infrastructure
│   │   ├── config/                      # Centralized env loading & startup validation
│   │   ├── postgres/                    # DBTX, TxManager (pgx.Tx + SAVEPOINT), Executor(ctx, pool)
│   │   ├── httpx/                       # DecodeJSON (2MB MaxBytesReader), WriteJSON, WriteError
│   │   └── middleware/                  # JWT RequireAuth, StructuredLogger (log/slog), CORS
│   └── modules/<context>/               # Bounded Contexts (identity, document, tracker, agentaccess, ai)
│       ├── domain/                      # Aggregates, Value Objects, Invariants, Repository/Gateway interfaces
│       ├── app/                         # Application Services (Use Cases) orchestrating domain + uow.UnitOfWork
│       ├── infra/                       # Postgres repos (queries.sql + sqlcgen/ + postgres_repo.go) & external gateways
│       └── delivery/                    # Request/Response DTOs + Chi HTTP handlers & MCP tools
└── migrations/                          # Idempotent embedded SQL migrations
```

### Layer Prohibitions
- **`domain/`**: Pure Go business rules and consumer/domain interfaces. NEVER import `pgx`, `chi`, `net/http`, `os`, or add HTTP-specific coupling.
- **`app/`**: Coordinates domain methods and `uow.UnitOfWork`. NEVER import `pgx`, `sql`, or `net/http`.
- **`infra/`**: Implements `domain` interfaces (`var _ domain.XRepository = (*PostgresXRepo)(nil)`). Each DB-backed module owns `infra/queries.sql` and its generated `infra/sqlcgen/` package (configured in `backend/sqlc.yaml`). Write SQL in `queries.sql`, regenerate with `sqlc generate`, and never hand-edit `sqlcgen/` or put business validation in `infra/`.
- **`delivery/http/`**: Owns JSON wire contracts (`camelCase` tags) via explicit `*Request` and `*DTO` structs. NEVER decode request JSON directly into `domain` aggregates or serialize `domain` structs raw without a DTO mapper.

## 2. Transaction & Concurrency Rules (Unit of Work)

- **Atomic Writes**: Any use case performing multiple writes or a Read-Modify-Write cycle MUST execute inside `s.uow.WithinTransaction(ctx, func(txCtx context.Context) error { ... })`.
- **Context Propagation**: Inside `WithinTransaction`, ALWAYS pass `txCtx` (never the outer `ctx`) to every repository method.
- **Repository Executor**: Every Postgres repository query MUST obtain its queries via `sqlcgen.New(postgres.Executor(ctx, r.pool))` instead of passing `r.pool` directly so active transactions and nested `SAVEPOINT`s enlist automatically.
- **Row-Level Locking**: Partial updates (`PATCH`) on mutable aggregates MUST call `GetByIDForUpdate` (`SELECT ... FOR UPDATE`) inside `WithinTransaction` to prevent Lost Update race conditions.
- **Keep Transactions Short**: Run CPU-intensive work (`bcrypt` password hashing) and external network calls (LLM/HTTP gateways) **outside** `WithinTransaction` so DB locks are held minimally.

## 3. Error Handling, Security & Observability

- **Domain Errors Only**: Return `*errs.Error` (`errs.Validation`, `errs.Unauthorized`, `errs.Forbidden`, `errs.NotFound`, `errs.Conflict`, `errs.Internal`).
- **Infra Error Mapping**: In `infra/`, map `pgx.ErrNoRows` -> `errs.NotFound(...)` and `postgres.IsUniqueViolation(err)` -> `errs.Conflict(...)`. Wrap unexpected DB/IO failures with `errs.Internal(code, safeClientMsg, err)`.
- **Zero Error Leakage**: NEVER send raw `err.Error()` from `pgx` or upstream services to clients. Always render errors via `httpx.WriteError(w, r, err)` (which logs `500` causes via `log/slog`).
- **Safe Payloads & Outbound Calls**:
  - Always decode JSON via `httpx.DecodeJSON` or `httpx.DecodeOptionalJSON` (`2MB` `http.MaxBytesReader`).
  - Read env vars ONLY in `internal/platform/config` (never call `os.Getenv` in handlers/services).
  - Validate user-supplied URLs against private/loopback/metadata IPs (SSRF) and escape path/query params (`url.PathEscape` / `url.QueryEscape`).
- **Logging**: Use structured `log/slog` (`slog.InfoContext` / `slog.ErrorContext`), never `fmt.Println` or `log.Printf`.

## 4. Adding a New Feature / Bounded Context

1. Define Aggregate Root, invariants, and Repository interface in `internal/modules/<ctx>/domain/`.
2. Implement Use Case in `internal/modules/<ctx>/app/service.go` (injecting `uow.UnitOfWork` + domain ports).
3. Implement SQL adapter in `internal/modules/<ctx>/infra/`: add queries to `queries.sql`, wire into `backend/sqlc.yaml`, generate `infra/sqlcgen/`, call `sqlcgen.New(postgres.Executor(ctx, r.pool))` in `postgres_repo.go`, and return non-nil empty slices (`make([]T, 0)`).
4. Create DTOs + `chi` handlers in `internal/modules/<ctx>/delivery/http/`.
5. Wire dependencies in `cmd/api/main.go`.
6. Write unit tests in `app/*_test.go` using in-memory mocks + `uow.Noop{}` (or a rollback-recording mock `UnitOfWork`).

## 5. Mandatory Verification Before Completion

```bash
cd backend
go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.29.0 generate   # Whenever queries.sql or migrations/*.up.sql change
go vet ./...
go test ./...
go build ./cmd/api
```
If Docker containers are running, rebuild and verify health (`docker compose up --build -d backend` -> `GET /api/v1/health`).
