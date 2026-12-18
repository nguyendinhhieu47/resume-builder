# EzCV Architecture, Security & Performance Hardening (Vercel) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the security holes found in the 2026-12-18 review, bring the backend up to the kashflow baseline where it fits serverless, and make the app deployable as one Vercel project (Next.js service + native Go service) with Cloudflare as DNS only, and resilient to idle-time cold starts and Supabase Free pauses.

**Architecture:** Security fixes first (AI key binding, SSRF-safe client, auth on AI routes, CSP, BYOK, direct same-origin API with CSRF origin checks), then platform work (goose + subcommands, strict config, refresh families, CI, archtest, request ids, shared rate limits, perf, RLS, idempotency), then serverless replacements for in-process state (scheduled maintenance endpoint, activity polling instead of SSE), a native Go entrypoint plus the Vercel Services configuration, resilience (client retries, backups, uptime monitoring), and frontend performance/tooling. Every task leaves `go test ./...` and the frontend checks green.

**Tech Stack:** Go 1.25 (chi, pgx/v5, sqlc, goose v3, caarlos0/env, testcontainers-go), Next.js 16 / React 19, Supabase Postgres, Vercel Services (beta) + Go runtime + Schedules (beta) + Firewall, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-18-architecture-review.md`

## Global Constraints

- Go module path `github.com/nguyendinhhieu47/resume-builder/backend` (written `$MOD`). `go` directive in `backend/go.mod` stays `go 1.25.0`; Dockerfile builder stays `golang:1.25-alpine`.
- New Go deps allowed: goose `v3.30.2`, caarlos0/env `v11.4.2`, testcontainers-go postgres `v0.45.0` (kashflow pins). If a version forces the `go` directive above 1.25.0, use the newest version that does not. No other new Go deps. No new npm deps.
- Follow `backend/AGENTS.md` (layers, UoW, `errs`, `httpx.WriteError`, slog only, env read only in `internal/platform/config`). Regenerate sqlc with `go run github.com/sqlc-dev/sqlc/cmd/sqlc@v1.29.0 generate` whenever `queries.sql` or migrations change; never hand-edit `sqlcgen/`.
- No in-process state may be relied on across requests in production (Vercel instances scale to zero and run concurrently). Per-instance caches are allowed only as an optimisation with a bounded TTL.
- Go tests use stdlib `testing` only. Postgres-backed tests carry `//go:build integration` and use `internal/platform/postgres/pgtest` (Task 7).
- Backend done-check: `cd backend && go vet ./... && go test ./... && go build ./...` (plus `go test -tags=integration ./...` when the task touches SQL). Frontend done-check: `cd frontend && npm run lint && npm run typecheck && npm test && npm run build`.
- TDD: write the failing test first, see it fail, then implement.
- Code, identifiers, logs, error `message`s and commits in English (Conventional Commits). Every new user-visible frontend string goes into all 6 locale dictionaries (the i18n parity test enforces it).
- Backend error JSON keeps `{code, message}` and gains `traceId` (Task 12). No problem+json.
- Migrations are expand/contract: never drop or rename a column/table that the currently deployed code reads in the same migration that the new code stops reading it.
- No `//nolint` without a one-line justification. Never edit `open-source-resume/`.
- Agents never run `vercel deploy`, `vercel link`, `vercel firewall publish`, `vercel env add`, DNS changes or anything against the real Supabase project; those are owner steps listed in `docs/05-dev-and-deploy.md`.
- Env var names: `JWT_SECRET`, `TRUST_PROXY_HEADERS`, `ALLOWED_ORIGINS`, `CRON_SECRET`, `BACKEND_ORIGIN` (frontend → backend binding), `FRONTEND_INTERNAL_URL` (public site origin; native Go services cannot consume bindings), `DATABASE_URL`, `DATABASE_DIRECT_URL`, `AUTO_MIGRATE` (default `false`); GitHub secrets `DATABASE_DIRECT_URL`, `BACKUP_PASSPHRASE`.

## Review Focus

- A database deployed with the old `migrations.Apply` (schema 0001–0003, no goose table) must migrate cleanly on the first `ezcv migrate up` — `TestUpOnLegacySchema` (Task 7).
- Two tabs refreshing the same refresh token within seconds must not log the user out — `TestRefresh_ConcurrentReuseWithinGrace` (Task 10).
- Anonymous guest sessions keep working with AI chat after AI routes require auth — `TestAIRoutes_GuestAllowed` (Task 3).
- Bearer-token clients (MCP agents, PATs) must not be blocked by the new CSRF origin check, which applies only to cookie-authenticated requests — `TestOriginGuard_BearerSkipsCheck` (Task 6).
- An admin `OLLAMA_BASE_URL` on a private address keeps working after SSRF hardening — `TestSafeClient_AllowHostBypassesIPCheck` (Task 2).

---

## Phase A — Security

### Task 1: Bind server LLM keys to fixed provider endpoints

**Files:**
- Create: `backend/internal/modules/ai/app/provider.go`, `backend/internal/modules/ai/app/provider_test.go`, `backend/internal/modules/ai/infra/gateway_test.go`
- Modify: `backend/internal/modules/ai/app/service.go`, `backend/internal/modules/ai/app/agent.go`, `backend/internal/modules/ai/infra/gateway.go`

**Interfaces:**
- Produces: `func resolveProvider(defaults ProviderDefaults, provider, apiKey, model, baseURL string) (resolvedProvider, error)` — the single place deciding endpoint + key for `Assist`, `Chat`, `Review` (delete the duplicated switch blocks in `service.go`/`agent.go`). `resolvedProvider` keeps `Name, BaseURL, APIKey, Model, Enabled` and gains `ClientSupplied bool` (true when the base URL came from the client; Task 2 uses it).
- Rule: with no client `apiKey`, the server key is used and a client `baseURL` is rejected with `errs.Validation("BASE_URL_REQUIRES_API_KEY", ...)` unless it equals the provider default or the admin `OllamaBaseURL`. Defaults: openai `https://api.openai.com/v1`; gemini `https://generativelanguage.googleapis.com/v1beta/openai`.

- [ ] **Step 1: Failing tests** (`provider_test.go`):
  - `TestResolveProvider_ServerKeyRejectsCustomBaseURL`: defaults `OpenAIAPIKey:"srv-key"`; `("openai","","","https://attacker.example")` → error code `BASE_URL_REQUIRES_API_KEY`.
  - `TestResolveProvider_ServerKeyUsesFixedEndpoint`: baseURL `""` → `BaseURL=="https://api.openai.com/v1"`, `APIKey=="srv-key"`, `ClientSupplied==false`.
  - `TestResolveProvider_ClientKeyMayUseCustomBaseURL`: `apiKey "user-key"`, `baseURL "https://llm.example.com/v1"` → kept, `ClientSupplied==true`.
  - `TestResolveProvider_GeminiServerKeyFixedEndpoint`: gemini + server key + client baseURL → `BASE_URL_REQUIRES_API_KEY`.
  - `TestResolveProvider_OllamaAdminURLAllowed`: `OllamaBaseURL:"http://ollama:11434/v1"`, ollama, same baseURL → ok, `ClientSupplied==false`.
  - `TestResolveProvider_NoKeyFallsBackToBuiltin`: openai, no keys → `Name=="builtin"`.
- [ ] **Step 2:** `cd backend && go test ./internal/modules/ai/app/ -run TestResolveProvider -v` → FAIL (undefined).
- [ ] **Step 3:** Implement and route `Assist` and the agent/review resolution through it; keep `resolveSafeBaseURL` as the validator for client URLs.
- [ ] **Step 4:** `TestCompleteGemini_KeyInHeaderNotURL` (`httptest.Server`; make the Gemini base URL an unexported gateway field `geminiBaseURL`, default `https://generativelanguage.googleapis.com`) asserts no `key=` in `r.URL.RawQuery` and `r.Header.Get("x-goog-api-key")=="k"` → FAIL → implement → PASS.
- [ ] **Step 5:** Backend done-check → PASS.
- [ ] **Step 6: Commit** `fix(ai): never send server LLM keys to client-supplied base URLs`

### Task 2: SSRF-safe outbound HTTP client

**Files:**
- Create: `backend/internal/platform/safehttp/client.go`, `backend/internal/platform/safehttp/client_test.go`
- Modify: `backend/internal/modules/ai/infra/gateway.go`, `backend/internal/modules/ai/app/service.go` (`resolveSafeBaseURL`), `backend/cmd/api/main.go`

**Interfaces:**
- Produces: `package safehttp`; `type Options struct { Timeout time.Duration; AllowHosts []string }`; `func NewClient(opts Options) *http.Client`; `func IsBlockedIP(ip net.IP) bool`; `var ErrBlockedDestination = errors.New("safehttp: destination address is not allowed")`.
- `NewClient`: `net.Dialer.Control` rejects blocked IPs at connect time unless the dialed host is in `AllowHosts`; `CheckRedirect` returns `http.ErrUseLastResponse`.
- `IsBlockedIP` blocks loopback, private (RFC1918 + fc00::/7), link-local uni/multicast, unspecified, multicast, `100.64.0.0/10`, `0.0.0.0/8`, `192.0.0.0/24`, `198.18.0.0/15`, and IPv4-mapped IPv6 of these.
- Gateway: `NewHTTPCompletionGateway(trusted, untrusted *http.Client)`; `ClientSupplied` requests use `untrusted`. `main.go`: `untrusted = safehttp.NewClient(Options{Timeout: 60s, AllowHosts: [host of OLLAMA_BASE_URL]})`, `trusted = &http.Client{Timeout: 60s}`.
- `resolveSafeBaseURL` rejects when DNS lookup fails (`UNSAFE_BASE_URL`) and uses `safehttp.IsBlockedIP`.

- [ ] **Step 1: Failing tests:** `TestIsBlockedIP` table (`127.0.0.1, 10.1.2.3, 172.16.0.1, 192.168.1.1, 169.254.169.254, 100.100.100.200, 0.0.0.0, ::1, fd00::1, ::ffff:127.0.0.1, ::ffff:169.254.169.254` → true; `8.8.8.8, 1.1.1.1, 2606:4700::1111` → false); `TestSafeClient_BlocksLoopbackAtDial` (`httptest.NewServer` → `errors.Is(err, ErrBlockedDestination)`); `TestSafeClient_AllowHostBypassesIPCheck` (`AllowHosts: ["127.0.0.1"]` → 200); `TestSafeClient_DoesNotFollowRedirects` (302 → `resp.StatusCode==302`).
- [ ] **Step 2:** `go test ./internal/platform/safehttp/ -v` → FAIL. **Step 3:** Implement.
- [ ] **Step 4:** `TestResolveSafeBaseURL_RejectsUnresolvableHost` (`https://does-not-exist.invalid` → `UNSAFE_BASE_URL`) → FAIL → fix → PASS.
- [ ] **Step 5:** Wire gateway + `main.go`; backend done-check → PASS.
- [ ] **Step 6: Commit** `fix(security): add SSRF-safe outbound client for user-supplied AI endpoints`

### Task 3: Require auth and per-user limits on AI routes

**Files:**
- Create: `backend/internal/modules/ai/delivery/http/routes.go`, `routes_test.go`
- Modify: `backend/cmd/api/main.go`; frontend callers of `/ai/*` (ensure a session exists first via the existing `ensureSession()` where a call can precede it)

**Interfaces:**
- Produces: `func (h *Handler) Routes(limiters Limiters) chi.Router` mounting `POST /assist`, `/chat`, `/review`; `type Limiters struct { Assist, Chat *ratelimit.Limiter }` (assist 30/min; chat+review 15/min). Limiter key `"user:" + userID.String()`. Task 13 swaps the limiter type; keep the call site to one `allow(r, limiter)` helper so the swap is local.
- `main.go`: `priv.Mount("/ai", aiHandler.Routes(...))` inside the `RequireAuthWithUserCheck` group; delete the three public closures.

- [ ] **Step 1: Failing tests:** `TestAIRoutes_RequireAuth` (no token → 401); `TestAIRoutes_GuestAllowed` (JWT `anon:true, role:"guest"` → `POST /ai/assist {"action":"improve","text":"x"}` → 200 via builtin heuristic); `TestAIRoutes_RateLimitedPerUser` (limit 1: user A second call → 429 `RATE_LIMITED`; user B first call → not 429). Introduce a narrow `aiService` interface in the delivery package if needed.
- [ ] **Step 2–4:** FAIL → implement → backend + frontend done-checks PASS.
- [ ] **Step 5: Commit** `fix(ai): require authentication and per-user rate limits on AI endpoints`

### Task 4: Nonce-based CSP, runtime HSTS, single JWT secret name

**Files:**
- Create: `frontend/src/lib/security/csp.ts`, `frontend/src/lib/security/__tests__/csp.test.ts`, `frontend/src/lib/auth/jwt-secret.ts`
- Modify: `frontend/src/proxy.ts`, `frontend/next.config.ts`, `frontend/src/lib/env.server.ts`, `frontend/src/app/layout.tsx` (read nonce via `headers()` if any inline script needs it), render-pdf route, `.env*.example`

**Interfaces:**
- Produces: `buildCsp(opts: { nonce: string; isDev: boolean; connectOrigins: string[] }): string`; `securityHeaders(opts: { csp: string; hsts: boolean }): Record<string,string>`; `getJwtSecretBytes(): Uint8Array` (reads only `JWT_SECRET`) in `jwt-secret.ts`, re-exported from `env.server.ts`.
- `script-src 'self' 'nonce-<n>' 'strict-dynamic' 'wasm-unsafe-eval'` (+ `'unsafe-eval'` only when `isDev`); other directives as in today's `next.config.ts`; `connect-src 'self' blob: data:` plus `connectOrigins` (dev adds `http://localhost:8080 ws://localhost:3000`). `proxy.ts` makes a 16-byte base64 nonce per request, sets request header `x-nonce`, and sets CSP + security headers on every response incl. redirects; HSTS when `process.env.COOKIE_SECURE === 'true'` at runtime. `next.config.ts` no longer sets CSP/HSTS. Proxy `config.matcher` covers all pages (excludes `_next/static`, `_next/image`, `favicon.ico`).

- [ ] **Step 1: Failing tests:** prod CSP contains `'nonce-abc'` and does not match `/script-src[^;]*'unsafe-inline'/`; dev CSP contains `'unsafe-eval'`; HSTS present only when `hsts:true`; `getJwtSecretBytes()` with only `JWT_SECRET_KEY` set → empty bytes.
- [ ] **Step 2–4:** FAIL → implement → frontend done-check PASS.
- [ ] **Step 5:** `npm run build && npm start`; `curl -sI http://localhost:3000/` shows a nonce CSP; Playwright loads `/` and the CV builder with no CSP console violations.
- [ ] **Step 6: Commit** `fix(security): nonce-based CSP, runtime HSTS and a single JWT_SECRET`

### Task 5: Keep BYOK API keys in memory only

**Files:**
- Create: `frontend/src/lib/ai/byok-key-store.ts`, `frontend/src/lib/ai/__tests__/byok-key-store.test.ts`
- Modify: `frontend/src/features/cv-workbench/hooks/use-ai-assistant.ts`, `cover-letter-workbench.tsx`, any other reader/writer of a persisted `apiKey` (grep)

**Interfaces:**
- Produces: `getByokKey(provider: string): string`, `setByokKey(provider: string, key: string): void`, `clearByokKeys(): void` (module-level `Map`), `stripPersistedApiKey<T extends { apiKey?: string }>(s: T): Omit<T,'apiKey'>`. Persisted settings keep `provider`, `model`, `baseUrl`. On hydrate, a legacy persisted `apiKey` is moved into the store once and removed from storage.

- [ ] **Step 1: Failing tests:** per-provider round trip; `stripPersistedApiKey({provider:'openai',apiKey:'k'})` has no `apiKey`.
- [ ] **Step 2–4:** FAIL → implement + wire → frontend done-check PASS.
- [ ] **Step 5: Commit** `fix(security): stop persisting BYOK LLM keys to web storage`

### Task 6: Backend origin guard and trusted client IP

**Files:**
- Create: `backend/internal/platform/middleware/origin.go`, `origin_test.go`
- Modify: `backend/internal/platform/middleware/middleware.go` (`TrustedRealIP`), `backend/internal/platform/ratelimit/limiter.go` (`ClientIPFromRequest`), `backend/internal/platform/config/config.go` (+ test), `backend/cmd/api/main.go`

**Interfaces:**
- Config: `ALLOWED_ORIGINS` (comma-separated; default = `FRONTEND_ORIGIN`), `TRUST_PROXY_HEADERS` (bool, default `false`).
- Produces: `func OriginGuard(allowed []string) func(http.Handler) http.Handler` — for `POST/PUT/PATCH/DELETE`, when the request has **no** `Authorization: Bearer` header and **does** carry the `access_token` or `refresh_token` cookie, require `Origin` (else `Referer`'s origin) ∈ `allowed`; otherwise 403 `CSRF_FORBIDDEN`. Applied to `/api/v1` (not `/mcp`).
- `ClientIPFromRequest(r *http.Request, trustProxyHeaders bool) string`: when trusted, `X-Real-IP` if a valid IP, else the right-most valid `X-Forwarded-For` entry, else `RemoteAddr`; when not trusted, `RemoteAddr` only (drop the private-peer heuristic). `TrustedRealIP(trust bool)` passes the flag.

- [ ] **Step 1: Failing tests:** `TestOriginGuard_CookiePostFromForeignOrigin403`, `TestOriginGuard_CookiePostAllowedOrigin200`, `TestOriginGuard_CookiePostNoOriginNoReferer403`, `TestOriginGuard_BearerSkipsCheck`, `TestOriginGuard_GETUnaffected`; `TestClientIP_TrustedUsesXRealIP`, `TestClientIP_UntrustedIgnoresHeaders` (`X-Real-IP: 6.6.6.6`, RemoteAddr `10.0.0.5:1234` → `10.0.0.5`).
- [ ] **Step 2–4:** FAIL → implement → backend done-check PASS.
- [ ] **Step 5: Commit** `fix(security): origin guard for cookie-authenticated writes and explicit proxy trust`

## Phase B — Platform

### Task 7: goose migrations, `ezcv` subcommands, pgtest harness, migrate workflow

**Files:**
- Create: `backend/cmd/ezcv/{main.go,api.go,migrate.go,healthcheck.go}`, `backend/internal/platform/buildinfo/buildinfo.go`, `backend/internal/platform/postgres/pgtest/pgtest.go`, `backend/migrations/migrations_test.go` (integration), `.github/workflows/migrate.yml`
- Move: `backend/cmd/api/main.go` → `backend/cmd/ezcv/api.go` (delete `cmd/api`)
- Convert: `migrations/0001_init.up.sql`+`.down.sql` → `0001_init.sql`; `0002_guest_and_mcp.up.sql` → `0002_guest_and_mcp.sql`; `0003_supabase_rls_lockdown.up.sql` → `0003_supabase_rls_lockdown.sql` (goose `-- +goose Up/Down`, `StatementBegin/End` around `DO $$`; statements stay idempotent)
- Modify: `backend/migrations/embed.go`, `backend/sqlc.yaml`, `backend/Dockerfile`, `compose.yml` (local only), `.github/workflows/ci.yml`, `backend/AGENTS.md`, `backend/internal/platform/config/config.go` (+ test: `AUTO_MIGRATE` default `false`)

**Interfaces:**
- Produces: `migrations.FS embed.FS`; `migrations.Up(ctx context.Context, db *sql.DB) error`; `migrations.Status(ctx context.Context, db *sql.DB, w io.Writer) error` — goose `Provider` + `lock.NewPostgresSessionLocker()`, `*sql.DB` via `pgx/v5/stdlib`, connecting with `DATABASE_DIRECT_URL` when set, else `DATABASE_URL`.
- `pgtest.New(t testing.TB) *pgxpool.Pool` — one `postgres:17-alpine` testcontainer per test binary (`sync.Once`), a fresh database per call, `migrations.Up` applied.
- CLI: `ezcv api | migrate up | migrate status | healthcheck | version`; unknown → exit 2 with usage. `healthcheck` GETs `http://127.0.0.1:$PORT/api/v1/health` (Task 8 switches to `/readyz`). `buildinfo.Version/Commit/BuiltAt` via `-ldflags -X`.
- Dockerfile: builds `./cmd/ezcv` → `/usr/local/bin/ezcv`, `CMD ["ezcv","api"]`, listens on `$PORT` (default 8080), still non-root.
- `migrate.yml`: on push to `main` touching `backend/migrations/**` and on `workflow_dispatch`; runs `go run ./cmd/ezcv migrate up` in `backend/` with `DATABASE_DIRECT_URL: ${{ secrets.DATABASE_DIRECT_URL }}`; `concurrency: migrate-production`.
- Local `compose.yml`: one-shot `migrate` service (`command: ["ezcv","migrate","up"]`), backend `depends_on` it with `service_completed_successfully`.

- [ ] **Step 1: Failing tests** (`//go:build integration`): `TestUpFreshDatabase` (version 3), `TestUpIsRepeatable`, `TestUpOnLegacySchema` (raw-exec the three legacy SQL texts, then `Up` → nil, version 3); unit `TestRun_UnknownCommand` (exit 2, usage on stderr).
- [ ] **Step 2:** `go test -tags=integration ./migrations/ -v` → FAIL.
- [ ] **Step 3:** Implement; re-run sqlc → `git diff --exit-code internal/modules` clean.
- [ ] **Step 4:** Backend done-check + integration → PASS; `docker compose --env-file .env.local.example --profile local-db config -q` → 0; `docker build -t ezcv-api backend` → success.
- [ ] **Step 5: Commit** `feat(platform): goose migrations, ezcv subcommands, Postgres test harness and migrate workflow`

### Task 8: Frontend calls the Go API directly (remove BFF proxy hop)

**Files:**
- Delete: `frontend/src/app/api/proxy/[...path]/route.ts` (and its helpers once unused: `validateProxyPath`, `extractForwardedClientIp`)
- Modify: `frontend/src/lib/api-client.ts`, `frontend/src/lib/env.server.ts`, `frontend/next.config.ts`, `frontend/Dockerfile`, `compose.yml`, `frontend/src/app/**/login/page.tsx` (+ form/action), `.env*.example`
- Create: `frontend/src/lib/redirect.ts`, `frontend/src/lib/__tests__/redirect.test.ts`, `frontend/src/lib/__tests__/api-client.test.ts`, `frontend/src/lib/__tests__/backend-url.test.ts`

**Interfaces:**
- Browser base URL is the relative `/api/v1` (credentials `include`, cookies sent same-origin; no `Authorization` header from the browser). Server-side code (Server Components, `/api/auth/*` route handlers, render route) uses `backendApiUrl(): string` = `new URL('/api/v1', process.env.BACKEND_ORIGIN).toString()` with fallback `http://localhost:8080/api/v1`; it forwards the user's `access_token` cookie as `Authorization: Bearer`. `BACKEND_ORIGIN` comes from the Vercel binding (Task 21) or env locally.
- Local/compose routing: `next.config.ts` `rewrites()` maps `/api/v1/:path*` and `/mcp` to `${BACKEND_REWRITE_ORIGIN}` only when that build-time env var is set (compose passes it as a Docker build `ARG`); on Vercel it is unset because Services routes these paths before Next.
- `sanitizeInternalRedirect(target?: string, fallback = '/dashboard'): string` moves to `redirect.ts` (no `server-only`), additionally rejects `[\u0000-\u001F\u007F]` and requires `new URL(target,'http://internal.invalid').origin === 'http://internal.invalid'`. Login reads `redirectTo` and navigates to the sanitized target after success.
- `api-client.ts`: `mockData` fallback only when `NEXT_PUBLIC_USE_MOCK === 'true'` and not production; 401 handling keeps today's refresh-then-retry behaviour (via `/api/auth/refresh`) if present.

- [ ] **Step 1: Failing tests:** `"/\t/evil.com"`, `"/\n//evil.com"` → fallback; `"/cv-builder?id=1"` kept; `backendApiUrl()` with `BACKEND_ORIGIN=https://x.internal` → `https://x.internal/api/v1`; api-client with mock off and stubbed `fetch` returning 401 → throws `ApiError`.
- [ ] **Step 2–4:** FAIL → implement → frontend done-check PASS.
- [ ] **Step 5:** Local smoke: `docker compose --env-file .env.local --profile local-db up --build -d`, log in as guest, open the builder, edit, run an AI chat — all requests go to `/api/v1/*` (no `/api/proxy`).
- [ ] **Step 6: Commit** `refactor(frontend): call the Go API same-origin and drop the BFF proxy`

### Task 9: Strict config, serverless pool defaults, liveness/readiness

**Files:**
- Modify: `backend/internal/platform/config/config.go` (+ test), `backend/internal/platform/postgres/uow.go` (pool defaults, retry), `backend/cmd/ezcv/api.go`, `backend/cmd/ezcv/healthcheck.go`
- Create: `backend/internal/platform/health/health.go`, `health_test.go`

**Interfaces:**
- Config via `github.com/caarlos0/env/v11` struct tags; same names, defaults and validations, except `DB_MAX_CONNS` default `3`, `DB_MIN_CONNS` default `0` (native Go functions serve one request per instance, so many small pools hit the Supabase pooler). Malformed `DB_MAX_CONNS`, `DB_MIN_CONNS`, `AUTO_MIGRATE`, `PORT`, `TRUST_PROXY_HEADERS` → `Load()` error.
- `ConnectWithRetry` default attempts `3`, backoff `250ms * attempt`; `MaxConnIdleTime` `1m`.
- `health.Routes(p interface{ Ping(context.Context) error }) chi.Router`: `GET /healthz` → 200 `{"status":"ok"}` (no DB); `GET /readyz` → ping with 2s timeout → 200 `{"status":"ok"}` / 503 `{"status":"unavailable"}`. Mounted at root and at `/api/v1/healthz|readyz`; `/api/v1/health` becomes an alias of readyz without `architecture/pdfEngine/mcp` fields. `healthcheck` probes `/readyz`.

- [ ] **Step 1: Failing tests:** `TestLoad_InvalidIntFails`, `TestLoad_InvalidBoolFails`, `TestLoad_ServerlessPoolDefaults` (3/0, AutoMigrate false), `TestHealthz_NoDB`, `TestReadyz_DBDown` (503), `TestReadyz_OK`.
- [ ] **Step 2–4:** FAIL → implement → backend done-check PASS.
- [ ] **Step 5: Commit** `feat(platform): strict env config, serverless pool defaults and health endpoints`

### Task 10: Refresh token families with reuse detection

**Files:**
- Create: `backend/migrations/0004_refresh_token_families.sql`, `backend/internal/modules/identity/app/refresh_test.go`, `backend/internal/modules/identity/infra/refresh_repo_integration_test.go`
- Modify: `identity/domain/user.go`, `identity/infra/queries.sql`, `identity/infra/postgres_repo.go`, `identity/app/service.go` (+ existing tests), `backend/sqlc.yaml`

**Interfaces:**
- Migration: `refresh_tokens` + `family_id UUID` (backfill `= id`, then `NOT NULL`), `consumed_at TIMESTAMPTZ`, index `(family_id)`.
- Produces:
  ```go
  type RefreshTokenRepository interface {
      Save(ctx context.Context, userID, familyID uuid.UUID, tokenHash string, expiresAt time.Time) error
      Consume(ctx context.Context, tokenHash string, now time.Time) (ConsumedRefreshToken, error) // NotFound if missing/expired
      RevokeAllByUser(ctx context.Context, userID uuid.UUID) error
      DeleteExpired(ctx context.Context, now time.Time) (int64, error)
  }
  type ConsumedRefreshToken struct {
      UserID, FamilyID     uuid.UUID
      PreviouslyConsumedAt *time.Time // nil on first use
  }
  ```
  `Consume` locks the row, sets `consumed_at = now` only if null, returns the prior value.
- Service: login/register/guest start a family (`uuid.New()`); refresh keeps it. First use → rotate. Prior consume ≤ **10 s** ago → 401 `INVALID_TOKEN`, no revoke. Older → `RevokeAllByUser` committed, then 401 `TOKEN_REUSED` (tx callback returns nil with a `reused` flag; error returned after commit).

- [ ] **Step 1: Failing tests:** `TestRefresh_RotatesWithinFamily`, `TestRefresh_ReuseRevokesAllAndCommits`, `TestRefresh_ConcurrentReuseWithinGrace` (3 s → `INVALID_TOKEN`, no revoke); integration `TestConsume_ReturnsPreviousConsumedAt`.
- [ ] **Step 2–4:** FAIL → implement → backend + integration PASS.
- [ ] **Step 5: Commit** `feat(identity): refresh token families with reuse detection`

### Task 11: Backend CI hardening and repository integration tests

**Files:**
- Create: `backend/.golangci.yml`, `backend/internal/modules/document/infra/postgres_repo_integration_test.go`, `backend/internal/modules/tracker/infra/postgres_repo_integration_test.go`
- Modify: `.github/workflows/ci.yml`, code flagged by the linters

**Interfaces:**
- golangci-lint v2: `linters.default: standard` + `gosec`, `bodyclose`, `errorlint`, `noctx`; formatters `gofmt`, `goimports`; `sqlcgen` excluded as generated. Fix every finding.
- CI backend job: `go-version-file: backend/go.mod`; sqlc drift check; `golangci/golangci-lint-action`; `go vet`; `go test -race ./...`; `go test -race -tags=integration ./...`; `go run golang.org/x/vuln/cmd/govulncheck@latest ./...`; `go build ./cmd/ezcv`.

- [ ] **Step 1:** New tests `TestDocumentRepo_GetByIDScopedToOwner`, `TestDocumentRepo_ListActiveExcludesTrashed`, `TestApplicationRepo_CountByUser`.
- [ ] **Step 2:** `golangci-lint run ./...` → fix findings. **Step 3:** unit + integration with `-race` PASS; `govulncheck ./...` clean (bump deps within Global Constraints if needed).
- [ ] **Step 4: Commit** `ci(backend): lint, race, vuln scan and Postgres integration tests`

### Task 12: Architecture test, layering fixes, request ids in errors

**Files:**
- Create: `backend/internal/archtest/archtest_test.go`, `backend/internal/shared/auth/principal.go`, `backend/internal/modules/document/contract/contract.go`, `backend/internal/modules/agentaccess/contract/contract.go`, `backend/internal/platform/httpx/httpx_test.go`
- Move: `internal/platform/mcpserver/` → `internal/wiring/mcpserver/`; `internal/platform/pdfrender/` → `internal/modules/document/infra/pdfrender/`
- Modify: `platform/middleware/middleware.go`, `agentaccess/app/service.go`, `ai/app/agent.go`, `ai/app/toolkit.go`, `document/delivery/mcp/tools.go`, `tracker/delivery/mcp/tools.go`, `platform/httpx/httpx.go`, `cmd/ezcv/api.go`, `backend/AGENTS.md`, `frontend/src/lib/api-client.ts` (`ApiError.traceId`)

**Interfaces:**
- `shared/auth`: `type Principal` (today's `AuthPrincipal` fields), `WithPrincipal`, `PrincipalFromContext`, `UserIDFromContext`, `IsAnonymous`, `HasScope`, `ScopedDocumentID`, `FullUserScopes`; `middleware` may keep `type AuthPrincipal = auth.Principal`.
- `document/contract`: `MergeContentPatch(base, patch json.RawMessage) (json.RawMessage, error)` + the `DocType` constants `ai/app` uses. `agentaccess/contract`: exactly what document/tracker MCP tools use today.
- Archtest (`go list -json ./...` via `os/exec`) rules: (1) `internal/platform/**`, `internal/shared/**` import no `internal/modules/**`/`internal/wiring/**`; (2) `internal/modules/X/**` imports no `internal/modules/Y/**` except `.../Y/contract`; (3) `internal/modules/*/{domain,app}` import no `internal/platform/**`, `net/http`, `github.com/jackc/pgx/**`, `github.com/go-chi/**`; (4) `internal/modules/*/contract` imports only own `domain`, `internal/shared/**`, stdlib; (5) `cmd/**`, `internal/wiring/**` unrestricted.
- `httpx.TraceID(r *http.Request) string` = `x-vercel-id` header when present, else chi request id. Every `WriteError` body includes `"traceId"`. `StructuredLogger`: successful requests at Debug; status ≥400 → one `request failed` line (WARN 4xx / ERROR 5xx) with `traceId`, `status`, `method`, `route` (chi pattern), `durationMs`.

- [ ] **Step 1:** `TestArchitectureRules` (prints `importer -> imported (rule N)`) → FAIL with the 14 known violations; `TestWriteError_IncludesTraceID` (with and without `x-vercel-id`), `TestStructuredLogger_LogsFailuresOnly` → FAIL.
- [ ] **Step 2:** Apply moves, contracts, traceId and logging until green; backend + frontend done-checks PASS.
- [ ] **Step 3: Commit** `refactor(arch): enforce module boundaries and add trace ids to error responses`

### Task 13: Shared Postgres rate limits and Firewall runbook

**Files:**
- Create: `backend/migrations/0005_rate_limit_counters.sql`, `backend/internal/platform/ratelimit/pgstore.go`, `pgstore_integration_test.go`, `backend/internal/platform/ratelimit/policy.go`, `policy_test.go`, `deploy/vercel/firewall-rules.sh`
- Modify: `backend/internal/platform/ratelimit/limiter.go`, every limiter construction/use (`cmd/ezcv/api.go`, identity handler, document handler, AI routes, mcpserver), `backend/sqlc.yaml`

**Interfaces:**
- Table `rate_limit_counters(key text, window_start timestamptz, count int not null, PRIMARY KEY(key, window_start))`.
- Produces: `type Store interface { Hit(ctx context.Context, key string, window time.Duration, now time.Time) (count int, err error) }`; `NewPGStore(pool *pgxpool.Pool) Store` (single `INSERT ... ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1 RETURNING count`, window start = `now.Truncate(window)`); `NewMemoryStore() Store` (tests/dev). `type Policy struct { Name string; Limit int; Window time.Duration }`; `func (p Policy) Allow(ctx context.Context, s Store, key string) (bool, error)`. On store error: allow and log WARN (fail open — availability over strictness; Firewall rules are the outer guard). `DeleteBefore(ctx, cutoff time.Time) (int64, error)` on the PG store (used by Task 18).
- All existing limiters (guest, login IP/email, register IP, refresh IP, public read, share password, AI assist/chat, MCP) become `Policy` values with the same limits and windows; keys prefixed by policy name.
- `firewall-rules.sh`: idempotent `vercel firewall rules add` commands (flags mode) with `--rate-limit-action log` for: `POST /api/v1/auth/login` 20/60s per IP, `POST /api/v1/auth/register` 10/60s, `POST /api/v1/auth/guest` 10/3600s, `/api/v1/ai/` 60/60s, `/mcp` 120/60s, and a `deny` rule (staged as `log`) for path prefix `/api/internal/` when header `x-internal-render-token` does not exist. The script never runs `publish`; it ends by printing the `vercel firewall diff` command and the staged rollout steps.

- [ ] **Step 1: Failing tests:** `TestPolicy_AllowsUpToLimitThenBlocks` (memory store, limit 2 → true,true,false), `TestPolicy_NewWindowResets`, `TestPolicy_StoreErrorFailsOpen`; integration `TestPGStore_CountsAcrossClients` (two `PGStore` instances on one DB share counts).
- [ ] **Step 2–4:** FAIL → implement + migrate callers → backend + integration PASS; `bash -n deploy/vercel/firewall-rules.sh` → OK.
- [ ] **Step 5: Commit** `feat(security): Postgres-backed rate limits and Vercel Firewall rule script`

### Task 14: Document list summaries, bounded versions, FK indexes

**Files:**
- Create: `backend/migrations/0006_fk_indexes.sql`
- Modify: `document/infra/queries.sql`, `postgres_repo.go`, `document/domain/document.go`, `document/app/service.go`, `document/delivery/http/handler.go`, frontend list callers of `GET /documents`, `frontend/src/lib/workspace/documents-repo.ts`

**Interfaces:**
- `GET /api/v1/documents?view=summary` returns items without `content` and `designConfig` via new query `ListActiveDocumentSummariesByUser`; without `view=summary` the response is unchanged. Frontend list views that do not render CV content use `?view=summary` (verify each consumer).
- `MaxVersionsPerDocument = 50`; `VersionRepository.Prune(ctx, documentID uuid.UUID, keep int) (int64, error)` in the same transaction right after every version insert.
- `0006_fk_indexes.sql` (`CREATE INDEX IF NOT EXISTS`, partial `WHERE col IS NOT NULL`): `job_applications(resume_id)`, `job_applications(cover_letter_id)`, `documents(linked_resume_id)`, `agent_tokens(document_id)`, `agent_audit_logs(token_id)`.

- [ ] **Step 1: Failing tests:** `TestCreateVersion_PrunesBeyondLimit`, `TestList_SummaryViewOmitsContent`, integration `TestPrune_KeepsNewest` (55 → 50, oldest 5 gone).
- [ ] **Step 2–4:** FAIL → implement → backend (+integration) + frontend PASS.
- [ ] **Step 5: Commit** `perf(document): summary list view, bounded version history and FK indexes`

### Task 15: Auth hot-path caching

**Files:**
- Create: `backend/internal/platform/middleware/usercache.go`, `usercache_test.go`
- Modify: `backend/internal/modules/agentaccess/app/service.go` (+ test), `backend/cmd/ezcv/api.go`

**Interfaces:**
- `func CachedUserExists(check UserExistsChecker, ttl time.Duration, maxEntries int, now func() time.Time) UserExistsChecker` — caches positive answers only, TTL `30s`, max `10_000`; errors and `false` never cached.
- `AuthenticateToken` calls `TouchUsage` only when `tok.LastUsedAt == nil || now.Sub(*tok.LastUsedAt) >= time.Minute`.

- [ ] **Step 1: Failing tests:** `TestCachedUserExists_CachesPositiveWithinTTL`, `TestCachedUserExists_DoesNotCacheNegative`, `TestAuthenticateToken_ThrottlesTouch`.
- [ ] **Step 2–4:** FAIL → implement → backend done-check PASS.
- [ ] **Step 5: Commit** `perf(auth): cache user existence checks and throttle agent token touches`

### Task 16: Row-level security under a scoped role

**Files:**
- Create: `backend/migrations/0007_user_scope_rls.sql`, `backend/internal/platform/postgres/rls_integration_test.go`
- Modify: `backend/internal/shared/uow/uow.go`, `backend/internal/platform/postgres/uow.go`, `document/app/service.go`, `tracker/app/service.go`, `agentaccess/app/service.go`, their test fakes, `backend/AGENTS.md`

**Interfaces:**
- Migration: `CREATE ROLE ezcv_user_scope NOLOGIN` (guarded `DO $$ ... IF NOT EXISTS`); `GRANT ezcv_user_scope TO CURRENT_USER`; `GRANT USAGE ON SCHEMA public` + `SELECT, INSERT, UPDATE, DELETE` on `users, documents, document_versions, job_applications, agent_tokens, agent_audit_logs`. Policies `TO ezcv_user_scope` with `USING` + `WITH CHECK`: `user_id = NULLIF(current_setting('app.user_id', true), '')::uuid` (documents, job_applications, agent_tokens, agent_audit_logs); `id = ...` (users); `document_versions` via `EXISTS (SELECT 1 FROM documents d WHERE d.id = document_id AND d.user_id = ...)`. No `FORCE ROW LEVEL SECURITY`.
- `uow.UnitOfWork` gains `WithinUserTransaction(ctx context.Context, userID uuid.UUID, fn func(ctx context.Context) error) error` (`uow.Noop` implements it). `TxManager` runs `SET LOCAL ROLE ezcv_user_scope` and `SELECT set_config('app.user_id', $1, true)` before `fn`; nested calls reuse the tx via SAVEPOINT and must carry the same user (different user → error). Works through the Supabase transaction pooler (transaction-local settings only).
- All user-facing methods of document, tracker and agentaccess services (reads included) use `WithinUserTransaction`. System paths stay unscoped: identity, public share read, ownership transfer, maintenance (Task 18), `AuthenticateToken`, rate-limit store.

- [ ] **Step 1: Failing integration tests:** `TestRLS_HidesOtherUsersRows`, `TestRLS_BlocksCrossUserInsert`, `TestRLS_SystemPathsUnaffected` (public share lookup, guest-merge `TransferOwnership`, `DeleteAnonymousInactiveUsers`, agent token lookup through the real repos).
- [ ] **Step 2:** `go test -tags=integration ./internal/platform/postgres/ -v` → FAIL.
- [ ] **Step 3–4:** Implement; backend + full integration PASS.
- [ ] **Step 5: Commit** `feat(security): enforce per-user row-level security for user-scoped queries`

### Task 17: Idempotency-Key for create-style POSTs

**Files:**
- Create: `backend/migrations/0008_idempotency_keys.sql`, `backend/internal/platform/idempotency/{middleware.go,store.go,queries.sql,sqlcgen/}`, `middleware_test.go`, `store_integration_test.go`
- Modify: `backend/sqlc.yaml`, `backend/cmd/ezcv/api.go`, `middleware.go` (CORS allow `Idempotency-Key`), `frontend/src/lib/workspace/documents-repo.ts` (send `crypto.randomUUID()` on create/import/duplicate; reuse the key on its retry), tracker create caller

**Interfaces:**
- Table `idempotency_keys(user_id uuid, key text, request_hash bytea, status_code int, response_body bytea, content_type text, created_at timestamptz default now(), PRIMARY KEY(user_id, key))`.
- `idempotency.Middleware(store Store) func(http.Handler) http.Handler` on `POST /documents`, `/documents/import`, `/documents/{id}/duplicate`, `/applications`. No header → pass-through; key > 255 chars → 400 `VALIDATION_FAILED`; hash = SHA-256(method + route path + body); claim with `status_code = 0`; different hash → 422 `IDEMPOTENCY_KEY_REUSED`; in progress → 409 `IDEMPOTENCY_IN_PROGRESS`; completed → replay status, content type, body; handler 5xx → delete the claim. `Store.DeleteOlderThan(ctx, cutoff time.Time) (int64, error)` (Task 18, 24 h).

- [ ] **Step 1: Failing tests:** `TestIdempotency_ReplaysCompletedResponse`, `TestIdempotency_DifferentBodySameKey422`, `TestIdempotency_InProgress409`, `TestIdempotency_ServerErrorReleasesKey`, `TestIdempotency_NoHeaderPassesThrough`; integration `TestStore_ClaimIsAtomic`.
- [ ] **Step 2–4:** FAIL → implement → backend (+integration) + frontend PASS.
- [ ] **Step 5: Commit** `feat(api): Idempotency-Key support for create endpoints`

## Phase C — Serverless replacements and Vercel

### Task 18: Scheduled maintenance endpoint

**Files:**
- Create: `backend/internal/wiring/maintenance/maintenance.go`, `maintenance_test.go`, `backend/internal/wiring/maintenance/handler.go`, `handler_test.go`
- Modify: `backend/cmd/ezcv/api.go` (remove `runGuestCleanupLoop`; mount handler), `backend/internal/platform/config/config.go` (`CRON_SECRET`, required ≥ 16 chars in staging/production)

**Interfaces:**
- Produces: `type Deps struct { Guests interface{ CleanupInactiveGuests(context.Context, time.Duration) (int64, error) }; RefreshTokens interface{ DeleteExpired(context.Context, time.Time) (int64, error) }; Idempotency interface{ DeleteOlderThan(context.Context, time.Time) (int64, error) }; RateLimits interface{ DeleteBefore(context.Context, time.Time) (int64, error) } }`; `func Run(ctx context.Context, d Deps, now time.Time) (Report, error)` — guests inactive > 90 days, expired refresh tokens, idempotency keys older than 24 h, rate-limit windows older than 24 h; each step runs even if an earlier one fails; errors joined. `Report` holds the four counts.
- `Handler(secret string, d Deps) http.Handler` at `POST /api/v1/internal/jobs/maintenance`: requires `Authorization: Bearer <CRON_SECRET>` (constant-time compare; 401 otherwise; 503 when secret unset), runs `Run` with a 60 s timeout, returns 200 JSON report, logs counts. Idempotent by construction (deletes only). Vercel Schedule wiring lands in Task 21 (path target, because the Go service is one function that also serves public routes, so it cannot be a scheduler-only private function).

- [ ] **Step 1: Failing tests:** `TestRun_CallsAllSteps`, `TestRun_ContinuesAfterStepError`, `TestHandler_RejectsMissingOrWrongSecret`, `TestHandler_ReturnsReport`.
- [ ] **Step 2–4:** FAIL → implement → backend done-check PASS.
- [ ] **Step 5: Commit** `feat(ops): secret-protected maintenance endpoint replacing the in-process cleanup loop`

### Task 19: Activity polling instead of in-memory SSE

**Files:**
- Delete: `backend/internal/platform/realtime/` (broker + `/events` handler), `frontend/src/lib/sse-client.ts` (if unused after this task)
- Modify: MCP tool code that calls `Broker.Publish` (ensure an audit entry with `documentId`, `toolName`, `clientName`, `updatedAt` is recorded instead — add fields to the audit log if missing, via migration `0009_audit_log_event_fields.sql` only if needed), `agentaccess` activity query/handler, `backend/cmd/ezcv/api.go`, `backend/internal/wiring/mcpserver`, `frontend/src/lib/agent-events.ts`
- Create: `frontend/src/lib/__tests__/agent-events.test.ts`, backend handler test for `since`

**Interfaces:**
- `GET /api/v1/agent/activity?since=<RFC3339Nano>&limit=<1..100>` returns entries strictly newer than `since`, oldest first, plus `nextSince` (timestamp of the last entry, or the input when empty). Without `since` the current behaviour stays.
- Frontend `createActivityPoller(opts: { fetchActivity: (since?: string) => Promise<{ items: AgentActivity[]; nextSince: string }>; onEvent: (e: AgentActivity) => void; intervalMs?: number; idleIntervalMs?: number; idleAfterMs?: number; now?: () => number; schedule?: (cb: () => void, ms: number) => unknown; isVisible?: () => boolean }): { start(): void; stop(): void }` — polls every `5000` ms while the tab is visible, slows to `30000` ms after `120000` ms without events, pauses when hidden, resumes immediately on visibility. `agent-events.ts` keeps its public API for current subscribers, backed by the poller.

- [ ] **Step 1: Failing tests:** backend `TestListActivity_SinceReturnsNewerOnly`; frontend poller: emits events from a fake fetch, advances `since`, switches to idle interval after 120 s of no events, does not poll while hidden.
- [ ] **Step 2–4:** FAIL → implement, delete realtime → backend + frontend done-checks PASS; archtest still green.
- [ ] **Step 5: Commit** `refactor(realtime): replace in-memory SSE fan-out with activity polling`

### Task 20: Native Go entrypoint for Vercel

**Files:**
- Create: `backend/internal/wiring/app/app.go`, `backend/internal/wiring/app/app_test.go`, `backend/api/index.go`, `backend/api/index_test.go`
- Modify: `backend/cmd/ezcv/api.go` (build the router through `app.New`), `backend/internal/modules/document/domain/schema_validator.go` (compile schemas lazily if they are compiled at package init), `backend/AGENTS.md`

**Interfaces:**
- Produces: `func New(ctx context.Context, cfg config.Config, logger *slog.Logger) (http.Handler, func(), error)` in `internal/wiring/app` — everything `cmd/ezcv/api.go` wires today (pool, repos, services, router); the returned func closes the pool. It never blocks on more than one DB ping (Task 9 retry settings) and never runs migrations unless `cfg.AutoMigrate`.
- `backend/api/index.go`: `package handler`; `func Handler(w http.ResponseWriter, r *http.Request)` — builds the app once per instance with `sync.Once` (config from env, JSON slog to stdout); on init failure every request gets 503 JSON `{"code":"UNAVAILABLE","message":"Service is starting or misconfigured","traceId":...}` and the error is logged once; init is retried on the next request after a failed attempt (do not cache the failure forever).
- `cmd/ezcv api` and the Vercel entrypoint share `app.New`, so local Docker/compose and Vercel serve identical routes.

- [ ] **Step 1: Failing tests:** `TestNew_ServesHealthz` (`app.New` with a `pgtest` pool URL under `//go:build integration` → `GET /healthz` 200); unit `TestHandler_InitFailureReturns503ThenRetries` (inject a failing then succeeding builder through an unexported package variable → first 503, second 200).
- [ ] **Step 2–4:** FAIL → implement → backend done-check (+integration) PASS; `go build ./api/` succeeds.
- [ ] **Step 5: Commit** `feat(deploy): native Go Vercel entrypoint sharing the API wiring`

### Task 21: Vercel Services configuration and deploy guide

**Files:**
- Create: `vercel.json` (repo root), `frontend/src/lib/__tests__/vercel-config.test.ts`
- Modify: `docs/05-dev-and-deploy.md` (rewrite the deploy section), `.env.production.example`, `.env.staging.example`, `README.md` (deploy pointer), `backend/AGENTS.md`

**Interfaces:**
- `vercel.json`:
  ```json
  {
    "$schema": "https://openapi.vercel.sh/vercel.json",
    "regions": ["sin1"],
    "services": {
      "frontend": {
        "root": "frontend",
        "bindings": [{ "type": "service", "service": "backend", "format": "url", "env": "BACKEND_ORIGIN" }]
      },
      "backend": {
        "root": "backend",
        "entrypoint": "api/index.go",
        "functions": { "api/index.go": { "maxDuration": 300 } }
      }
    },
    "rewrites": [
      { "source": "/api/v1/(.*)", "destination": { "service": "backend" } },
      { "source": "/mcp", "destination": { "service": "backend" } },
      { "source": "/mcp/(.*)", "destination": { "service": "backend" } },
      { "source": "/(.*)", "destination": { "service": "frontend" } }
    ],
    "schedules": {
      "maintenance": { "schedule": "0 */6 * * *", "path": "/api/v1/internal/jobs/maintenance", "requestMethod": "POST" }
    }
  }
  ```
  (`sin1` = Singapore, next to a Supabase `ap-southeast-1` project; the guide says to change it if Supabase lives elsewhere. `maxDuration` 300 is the Hobby ceiling; Pro may raise it to 800.)
- The backend reaches `/api/internal/render-pdf` through `FRONTEND_INTERNAL_URL` = the public site origin, protected by the constant-time `INTERNAL_RENDER_SECRET` check and the Firewall rule from Task 13.
- Deploy guide sections: architecture diagram (Cloudflare DNS → Vercel → services → Supabase); Cloudflare DNS-only records (proxy status *DNS only*); Vercel env vars per environment (`APP_ENV`, `DATABASE_URL` = Supabase pooler `:6543`, `DB_QUERY_EXEC_MODE=simple_protocol`, `JWT_SECRET`, `CRON_SECRET`, `INTERNAL_RENDER_SECRET`, `ALLOWED_ORIGINS`, `FRONTEND_ORIGIN`, `FRONTEND_INTERNAL_URL`, `TRUST_PROXY_HEADERS=true`, `COOKIE_SECURE=true`, provider keys); GitHub secrets for `migrate.yml` and `backup.yml`; expand/contract migration rule; Firewall runbook (`deploy/vercel/firewall-rules.sh`, log → review → enforce, owner publishes); limits (Hobby 300 s, 4.5 MB bodies; Services and Schedules are beta).
- **Owner verification gate** (in the guide, run before relying on production): `vercel link`, `vercel build` succeeds with the native Go service; preview deploy smoke — guest login, builder edit, **AI chat tokens arrive progressively (streaming, not one burst at the end)**, MCP `tools/list` with a PAT, PDF export, `vercel schedules invoke maintenance`. **Fallback** if the native Go service is rejected or does not stream: set the backend service to `"runtime": "container", "entrypoint": "Dockerfile"` (the Dockerfile stays maintained for this and for local compose), set Vercel env `PORT=8080`, and add the binding `{ "type": "service", "service": "frontend", "format": "url", "env": "FRONTEND_INTERNAL_URL" }` to the backend service.
- Test (`vercel-config.test.ts`, reads `../vercel.json`): `/api/v1/(.*)` and `/mcp` rewrites precede the catch-all, catch-all is last; backend `entrypoint === 'api/index.go'` and has no `runtime`; schedule path equals `/api/v1/internal/jobs/maintenance`.

- [ ] **Step 1:** `vercel-config.test.ts` → FAIL (file missing).
- [ ] **Step 2:** Add `vercel.json`, docs, env examples → frontend done-check PASS; `docker build -t ezcv-api backend` still succeeds (fallback path stays buildable).
- [ ] **Step 3: Commit** `feat(deploy): Vercel Services configuration and deployment guide`

### Task 22: Idle-time resilience: client retries, backups, uptime monitoring

**Files:**
- Create: `frontend/src/lib/retry-policy.ts`, `frontend/src/lib/__tests__/retry-policy.test.ts`, `.github/workflows/backup.yml`
- Modify: `frontend/src/lib/api-client.ts` (+ `frontend/src/lib/__tests__/api-client.test.ts`), `docs/05-dev-and-deploy.md` (new "Uptime, keep-alive and backups" section)

**Interfaces:**
- Produces: `RETRY_DELAYS_MS = [500, 1500]`; `shouldRetry(input: { method: string; status?: number; networkError: boolean; hasIdempotencyKey: boolean; attempt: number }): boolean` — true only when `attempt < RETRY_DELAYS_MS.length` and (`status` ∈ {502, 503, 504} or `networkError`) and (method is `GET`/`HEAD`, or `hasIdempotencyKey` is true). Never retries 4xx or aborted requests. `api-client.ts` applies it around `fetch`, waiting `RETRY_DELAYS_MS[attempt]` and reusing the same `Idempotency-Key`; aborts (`AbortError`) are not retried; the existing timeout covers each attempt.
- `backup.yml`: `schedule: cron '0 19 * * 0'` (Sunday 02:00 Asia/Ho_Chi_Minh) + `workflow_dispatch`; installs `postgresql-client-17` from the PGDG apt repo; `pg_dump --format=custom --no-owner --no-privileges "$DATABASE_DIRECT_URL" -f ezcv.dump`; `gpg --batch --yes --symmetric --cipher-algo AES256 --passphrase "$BACKUP_PASSPHRASE" ezcv.dump`; uploads only `ezcv.dump.gpg` with `actions/upload-artifact` (`retention-days: 30`); fails if either secret is empty; `permissions: contents: read`. The plaintext dump is deleted before upload.
- Docs section: Supabase Free pauses after ~7 days without activity and must be restored from the dashboard; the 6-hourly maintenance schedule and an uptime monitor keep it active (not guaranteed by Supabase; Pro removes the pause); set up a free uptime monitor (e.g. UptimeRobot or Better Stack) on `GET https://<domain>/api/v1/readyz` every 5 minutes with alerting after 2 consecutive failures, which also keeps Vercel instances warm; restore procedure: `gpg --decrypt ezcv.dump.gpg > ezcv.dump && pg_restore --clean --if-exists --no-owner -d "$DATABASE_DIRECT_URL" ezcv.dump`.

- [ ] **Step 1: Failing tests:** `shouldRetry` table — GET 503 attempt 0 → true; GET 503 attempt 2 → false; POST 503 without key → false; POST 503 with key → true; GET 404 → false; GET network error → true; api-client with stubbed `fetch` returning 503 then 200 for a GET → resolves with the 200 body after one retry (inject a zero-delay sleep).
- [ ] **Step 2–4:** FAIL → implement → frontend done-check PASS; `go run github.com/rhysd/actionlint/cmd/actionlint@latest .github/workflows/backup.yml` → no errors.
- [ ] **Step 5: Commit** `feat(ops): client retries for cold starts, encrypted weekly backups and uptime guide`


## Phase D — Frontend performance and tooling

### Task 23: Streaming, autosave and builder data-flow fixes

**Files:**
- Modify: `frontend/src/features/cv-workbench/hooks/use-ai-assistant.ts`, `use-cv-builder.ts`, `frontend/src/lib/workspace/documents-repo.ts`, `frontend/src/app/**/cv-builder/page.tsx`
- Create: `frontend/src/features/cv-workbench/lib/unload-patch.ts`, `delta-buffer.ts`, and their `__tests__`

**Interfaces:**
- `createDeltaBuffer(flush: (text: string) => void, schedule?: (cb: () => void) => void): { push(delta: string): void; flushNow(): void }` — one flush per animation frame (default `requestAnimationFrame`). Chat history persisted only on `done`, `error` or abort, outside any `setState` updater.
- `KEEPALIVE_BODY_LIMIT = 60_000`; `buildUnloadPatch(patch: object): object | null` — patch if JSON bytes ≤ limit; else without avatar/photo data URIs if that fits; else `null` (skip keepalive, rely on local mirror). The keepalive path never awaits `ensureSession()`.
- Local mirror writes trailing-debounced at `1500` ms.
- Builder page passes the server-fetched document as `initialDocument`; the hook skips its initial fetch when the id matches.

- [ ] **Step 1: Failing tests:** delta buffer coalescing; `buildUnloadPatch` with a 700 KB `data:image/png;base64,...` avatar → no data URI and ≤ 60 000 bytes; oversize text-only → `null`.
- [ ] **Step 2–4:** FAIL → implement + wire → frontend done-check PASS.
- [ ] **Step 5:** Playwright smoke: builder load issues one `GET /api/v1/documents/{id}`; AI chat streams.
- [ ] **Step 6: Commit** `perf(workbench): batch AI deltas, cap unload saves and drop duplicate fetch`

### Task 24: Bundle diet

**Files:**
- Modify: `frontend/src/app/layout.tsx`, `frontend/src/components/ghost-fibers*`, route-group layouts under `frontend/src/app/`, `article-detail-page.tsx` and its server page, ATS call site in `use-cv-builder.ts`
- Create: `frontend/src/components/ambient-background-lazy.tsx`, `frontend/src/i18n/pick-messages.ts`, `frontend/src/i18n/__tests__/pick-messages.test.ts`

**Interfaces:**
- `AmbientBackgroundLazy` (client) = `dynamic(() => import('./ghost-fibers').then(m => m.AmbientBackground), { ssr: false })`, used by the root layout.
- `pickMessages(messages: AbstractIntlMessages, namespaces: string[]): AbstractIntlMessages`; root provider gets only shared-chrome namespaces (grep `useTranslations(` in header/footer/common client components); route-group layouts add nested providers with their namespaces.
- Blog article object passed as a prop; client component no longer imports `blog-data.ts`. ATS evaluation reads `useDeferredValue(cv)`.

- [ ] **Step 1: Failing test:** `pickMessages({a:{x:'1'},b:{y:'2'}}, ['a'])` → `{a:{x:'1'}}`; unknown namespace ignored.
- [ ] **Step 2–4:** FAIL → implement → frontend done-check PASS; record First Load JS for `/` before/after in the commit body.
- [ ] **Step 5: Commit** `perf(frontend): lazy WebGL background and per-route message namespaces`

### Task 25: Frontend tooling, schema drift check, dead code

**Files:**
- Modify: `frontend/package.json` (`test`), `.github/workflows/ci.yml`, `frontend/Dockerfile` (npm cache mount), `frontend/scripts/export-schemas.mjs` (only if it needs an output-path flag)
- Delete (only after grep confirms zero importers): `frontend/src/lib/env.ts`, `useAtsStream`, `compilePdfAction`, `logoutAction`, `app/api/auth/login/route.ts` if nothing posts to it, any leftover of the removed proxy/SSE code

**Interfaces:**
- `"test": "node --experimental-strip-types --test \"src/**/__tests__/*.test.ts\""`.
- CI frontend job: `node scripts/export-schemas.mjs` then `git diff --exit-code -- ../backend/internal/modules/document/domain/schemas`.
- Dockerfile: `RUN --mount=type=cache,target=/root/.npm npm ci`.

- [ ] **Step 1:** Change the test script; `npm test` runs at least as many tests as before (compare counts) → PASS.
- [ ] **Step 2:** Schema export → `git diff --exit-code` clean (regenerate + commit if drifted).
- [ ] **Step 3:** Remove dead code; frontend done-check PASS.
- [ ] **Step 4: Commit** `chore(frontend): glob test discovery, schema drift gate and dead code removal`
