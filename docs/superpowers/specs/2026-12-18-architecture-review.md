# EzCV architecture, security & performance review (2026-12-18, revised for Vercel)

Source: code review of `backend/` (Go) and `frontend/` (Next.js), compared against the kashflow backend
(`C:\Workspace\000_KIM\kashflow\backend`: goose migrations, multi-command binary, archtest, RLS runner with
`SET LOCAL ROLE`, strict env config, Idempotency-Key, trace ids in errors).

## Deployment target (decided 2026-12-18)

- **Everything runs on Vercel** in one project using **Vercel Services** (beta): the Next.js app is the `frontend`
  service; the Go API is the `backend` service on the **native Go runtime** (`backend/api/index.go` exporting
  `Handler`, sharing its wiring with `ezcv api`). Fallback if the native service is rejected or does not stream: the same
  service as a container image from the maintained `backend/Dockerfile`. Public routing: `/api/v1/*` and `/mcp` → backend, everything else → frontend.
- **Cloudflare is DNS only** (records point at Vercel, proxy disabled). No Cloudflare compute, no reverse proxy in front
  of Vercel.
- **Database:** Supabase Postgres. Request traffic uses the transaction pooler (port 6543, simple protocol);
  migrations use `DATABASE_DIRECT_URL`.
- Consequences: no in-process state may be relied on across requests (rate limits, pub/sub), no in-process background
  loops, no long-lived listeners, migrations never run on cold start, function duration ≤ 300 s on Hobby / 800 s on Pro.

## Security requirements

- **S1 (critical).** The server's own LLM keys (`OPENAI_API_KEY`, `GEMINI_API_KEY`) are only ever sent to the fixed
  provider endpoints (`https://api.openai.com/v1`, `https://generativelanguage.googleapis.com/v1beta/openai`,
  `https://generativelanguage.googleapis.com/v1beta/models/...`). A client-supplied `baseUrl` is honoured only together
  with a client-supplied `apiKey`. The admin `OLLAMA_BASE_URL` stays trusted. Gemini keys travel in the
  `x-goog-api-key` header, never in the URL.
- **S2.** Outbound calls to client-supplied URLs are SSRF-safe: destination IP checked at dial time, no redirects
  followed, DNS failures rejected; blocked ranges include loopback, RFC1918, link-local, unspecified, multicast,
  IPv6 ULA, CGNAT `100.64.0.0/10`, and IPv4-mapped forms.
- **S3.** `/api/v1/ai/assist`, `/ai/chat`, `/ai/review` require an authenticated principal (guest JWT allowed) and are
  rate limited per user ID.
- **S4.** Refresh tokens rotate in families; presenting an already-consumed refresh token (outside a 10 s grace window)
  revokes every refresh token of that user and returns 401 `TOKEN_REUSED`.
- **S5.** Client IP comes from the header Vercel sets (`X-Real-IP`, else the right-most `X-Forwarded-For` entry) and is
  trusted only when `TRUST_PROXY_HEADERS=true`.
- **S6.** Production CSP has no `'unsafe-inline'` in `script-src` (nonce based). HSTS is decided at runtime. One JWT
  secret env name: `JWT_SECRET`.
- **S7.** User-supplied (BYOK) LLM API keys are never persisted to localStorage/sessionStorage.
- **S8.** The browser calls the Go API same-origin at `/api/v1` (no Next.js proxy hop). The Go API rejects
  cookie-authenticated unsafe requests whose `Origin`/`Referer` is not an allowed origin. `redirectTo` after login works
  and cannot redirect off-site. Production never substitutes mock data for real data.
- **S9.** Tenant isolation defence in depth: user-scoped queries run under a non-owner Postgres role with RLS policies
  keyed on `app.user_id`.
- **S10.** Rate limits hold across instances: counters live in Postgres; coarse per-IP limits are also expressed as
  Vercel Firewall rules (rolled out log → enforce by the owner).

## Architecture requirements

- **A1.** Versioned migrations with goose (embedded FS, advisory lock) run by `ezcv migrate up` from CI using
  `DATABASE_DIRECT_URL`; never on API start in production. Migrations are expand/contract: each one is compatible with
  the previously deployed app version.
- **A2.** One binary with subcommands: `api`, `migrate up`, `migrate status`, `healthcheck`, `version`.
- **A3.** Architecture rules enforced by a test (`internal/archtest`).
- **A4.** Strict config: malformed env values fail startup. Pool defaults suit serverless (small pool, no long startup
  retry loop).
- **A5.** `/healthz` (liveness) and `/readyz` (DB ping); no internal details in health output.
- **A6.** Every error response carries `traceId` (Vercel's `x-vercel-id` when present, else the request id); every
  4xx/5xx leaves one structured log line with it.
- **A7.** `Idempotency-Key` support on create-style POSTs.
- **A8.** Periodic maintenance (guest cleanup, expired refresh tokens, idempotency keys, rate-limit counters) runs from
  a Vercel Schedule hitting a secret-protected backend endpoint.
- **A9.** Agent (MCP) edits reach the open editor by polling a cheap activity endpoint; no in-memory pub/sub, no
  long-lived SSE `/events`.
- **A10.** Frontend/backend content schemas cannot drift silently (CI check).
- **A12.** Idle-time resilience: idempotent requests (GET/HEAD, or writes carrying an `Idempotency-Key`) retry on
  502/503/504 and network errors with 500 ms / 1500 ms backoff; an encrypted weekly `pg_dump` backup runs from GitHub
  Actions; the deploy guide covers the Supabase Free pause, an uptime monitor on `/api/v1/readyz` every 5 minutes, and
  the restore procedure.
- **A11.** `vercel.json` declares the services, routing, bindings, region and schedule; a deploy guide documents env
  vars, Cloudflare DNS-only setup, Supabase URLs, the migrate workflow and the Firewall runbook.

## Performance requirements

- **P1.** Document list can be fetched without `content`/`design_config`; version history bounded per document; FK
  columns used by `ON DELETE` actions indexed.
- **P2.** Per-instance short-TTL cache for user-existence checks; agent-token `last_used_at` written at most once per
  minute.
- **P3.** AI chat streaming does not rewrite localStorage per token; unload flush stays under the 64 KB keepalive cap;
  the CV is not fetched twice on the builder page.
- **P4.** WebGL background and all-namespace messages are not shipped to every page.

## Tooling requirements

- **T1.** Backend CI: Go version from `go.mod`, golangci-lint, govulncheck, `-race`, Postgres integration tests.
- **T2.** Frontend tests discovered by glob; dead code removed.

## Out of scope

- Rotating already-deployed provider keys (operator action).
- Publishing Vercel Firewall rules, linking the Vercel project, setting Vercel/GitHub secrets, DNS changes (owner
  actions; the plan ships scripts and docs).
- Full OpenAPI-first rewrite; switching the error wire format to problem+json; OpenTelemetry export (Vercel
  observability covers it).
- River workers, LISTEN/NOTIFY, Caddy (not applicable on Vercel).
