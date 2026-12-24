# Account and Identity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Email confirmation and password reset by 6-digit code, an account page (name, username, email, password, sessions, deletion), and an "email confirmed" fact the later AI-credits project can rely on.

**Architecture:** Extends the Go `identity` module: one `email_challenges` row per user and purpose, a `Notifier` port implemented by Resend or a log writer, and a per-user session cutoff checked by the existing cached user check. The document module learns "must this user confirm their email first" through a port wired in `wiring/app`. The Next.js app uses Server Actions for everything that touches session cookies and `apiClient` for the rest.

**Tech Stack:** Go 1.25, chi, pgx, sqlc 1.29, goose, PostgreSQL 17; Next.js 16, React 19, Zod 4, next-intl, React Aria Components, CSS Modules.

**Spec:** `docs/superpowers/specs/2026-12-25-account-identity-design.md`

## Global Constraints

- Follow `backend/AGENTS.md` and `frontend/AGENTS.md`. Outbound HTTP and bcrypt run outside transactions; no background goroutines. `domain` and `app` never import `internal/platform/**`, `net/http`, pgx or chi.
- Migration 0009 is additive and idempotent. New tables: RLS enabled, no policy, no grant to `ezcv_user_scope`.
- Codes: exactly 6 digits, valid 30 minutes, 5 wrong attempts, 60 seconds between emails of one kind, one-time use; a new email replaces the earlier code. Stored only as HMAC-SHA256.
- Email limits: confirm and change 5 per hour and 10 per day per account; reset 3 per hour and 10 per day per address; all kinds 10 per hour per IP.
- Codes and full email addresses never appear in logs, except the message printed by the development log notifier.
- Forgotten-password answers never reveal whether an address has an account, at either step.
- No links or buttons in emails that confirm anything.
- Passwords: 8 characters minimum, 72 **bytes** maximum. Names: 2–100 characters on the account page. Usernames: 3–40, `^[a-z0-9]+(-[a-z0-9]+)*$`, not reserved, not starting `guest-`.
- When email is not configured outside development: no public-link restriction, no confirm notice, and email flows answer `EMAIL_NOT_CONFIGURED`.
- User-facing text in all six locales (vi, en, zh-CN, zh-TW, ja, ko), at parity. Vietnamese copy says "bạn", is plain, and avoids jargon.
- UI in the Material 3 style of the relayout: components from `src/components/`, `--md-sys-*` tokens only, no older components, 48px touch targets, WCAG 2.2 AA, no clipped text from 390px.
- Work only inside this worktree. Never push. Never use `git stash`.

## Review Focus

1. A code pasted as "123 456" or with surrounding spaces or full-width digits (Japanese and Chinese keyboards) should work (Tasks 2 and 6).
2. The 30-minute access token has expired while the account page sat open: saving should refresh and succeed, not fail or sign the person out (Task 6).
3. Switching apps on a phone to read the code and coming back must not lose the screen's state, and reloading must not send another email (Task 6).
4. A person double-presses "Gửi lại" or "Xác nhận", or has two tabs open: one email, one success, no false error (Tasks 2 and 6).
5. Resend is down or slow: registration still succeeds, and nothing hangs beyond the send timeout (Tasks 2 and 3).

---

### Task 1: Session cutoff

Revoking a user's sessions must also refuse access tokens issued before that moment, everywhere.

**Files:**
- Create: `backend/migrations/0009_account_identity.sql`
- Modify: `backend/internal/platform/middleware/{middleware.go,usercache.go}` and tests, `backend/internal/modules/identity/{domain/user.go,app/service.go,infra/queries.sql,infra/postgres_repo.go}`, regenerated `infra/sqlcgen/`, `backend/internal/wiring/app/app.go`
- Test: `middleware/usercache_test.go`, `middleware` tests for both auth middlewares, `identity/app/refresh_test.go`, `identity/infra/session_cutoff_integration_test.go`

**Interfaces:**
- Produces, migration 0009 (whole schema for this plan):
  - `users.email_verified_at TIMESTAMPTZ NULL`, `users.sessions_valid_after TIMESTAMPTZ NULL`
  - `email_challenges(user_id UUID FK users ON DELETE CASCADE, purpose VARCHAR(20) CHECK IN ('verify_email','change_email','reset_password'), challenge_id UUID NOT NULL, email VARCHAR(255) NOT NULL, code_hash TEXT NOT NULL, attempts SMALLINT NOT NULL DEFAULT 0, sent_at, expires_at TIMESTAMPTZ NOT NULL, consumed_at TIMESTAMPTZ NULL, PRIMARY KEY (user_id, purpose))`, index on `expires_at`
  - `former_usernames(username VARCHAR(80) PRIMARY KEY, user_id UUID FK users ON DELETE CASCADE, released_at TIMESTAMPTZ NOT NULL)`, index on `user_id`
- Produces, middleware: `type SessionState struct { Exists bool; ValidAfter time.Time }`; `type SessionChecker func(ctx context.Context, userID uuid.UUID) (SessionState, error)` replacing `UserExistsChecker`; `CachedSessions(...)` replacing `CachedUserExists` with the same caching rules; `RequireAuthWithUserCheck(jwtSecret, SessionChecker)`; `RequireAgentAuth(jwtSecret, authenticator, SessionChecker)`.
- Produces, domain: `User.EmailVerifiedAt *time.Time`, `User.SessionsValidAfter *time.Time`; `ConsumedRefreshToken.CreatedAt time.Time`; `UserRepository.InvalidateSessions(ctx, userID) (time.Time, error)` (sets the cutoff to the database's `NOW()` and returns it).
- Produces, app: unexported `s.restartSessionsInTx(txCtx, user) (AuthSession, error)`: invalidates sessions, revokes refresh tokens, issues a new session that passes the cutoff.

- [ ] **Step 1: Failing middleware tests.** A token with `iat` before `ValidAfter` gets 401 `SESSION_INVALID` from both middlewares; a token whose `iat` equals `ValidAfter` truncated to the second passes; zero `ValidAfter` passes; a missing user gets 401 on `/mcp` with a JWT; PAT and pair tokens are unaffected; the cache returns the cached `ValidAfter` for at most 30s.
- [ ] **Step 2: Implement.** JWT `iat` has second precision, so compare with `ValidAfter.Truncate(time.Second)`. A JWT without `iat` counts as issued at the zero time.
- [ ] **Step 3: Failing refresh test.** `Refresh` with a token whose `CreatedAt` is before the user's `SessionsValidAfter` returns `SESSION_EXPIRED` and issues nothing. This closes the race where a refresh runs at the same moment as a revocation.
- [ ] **Step 4: Implement the migration, queries and `restartSessionsInTx`.** The new session's access token uses `max(app clock, cutoff)` as its issue time, so clock skew cannot sign the person out. Down section drops what Up added.
- [ ] **Step 5: Integration test.** After `InvalidateSessions` plus a new session in one transaction, the new refresh token works and one created earlier does not.
- [ ] **Step 6: Verify and commit.** `go vet ./... && go test ./...`, then `go test -tags=integration ./migrations/... ./internal/modules/identity/... ./internal/wiring/...`.

### Task 2: Email sending and codes

**Files:**
- Create: `identity/domain/{challenge.go,notifier.go}`, `identity/app/challenge.go`, `identity/infra/{challenge_repo.go,code_hasher.go}`, `identity/infra/mail/{resend.go,log.go,disabled.go,render.go,messages.go}`, tests beside them
- Modify: `platform/config/config.go` and test, `identity/infra/queries.sql` + sqlcgen, `wiring/maintenance/maintenance.go` and test

**Interfaces:**
- Produces, domain:

```go
type ChallengePurpose string // PurposeVerifyEmail, PurposeChangeEmail, PurposeResetPassword
type Challenge struct {
	UserID uuid.UUID; Purpose ChallengePurpose; ID uuid.UUID; Email, CodeHash string
	Attempts int; SentAt, ExpiresAt time.Time; ConsumedAt *time.Time
}
type ChallengeRepository interface {
	// Start stores c unless one of the same kind was sent after cooldownBefore; then ok is false and prev is that one.
	Start(ctx context.Context, c Challenge, cooldownBefore time.Time) (prev Challenge, ok bool, err error)
	Get(ctx context.Context, userID uuid.UUID, p ChallengePurpose) (Challenge, error)
	// SpendAttempt atomically adds one attempt to a live challenge and returns it; NotFound when none is live.
	SpendAttempt(ctx context.Context, userID uuid.UUID, p ChallengePurpose, now time.Time) (Challenge, error)
	// Consume marks exactly this challenge used; false when it already was or has been replaced.
	Consume(ctx context.Context, userID uuid.UUID, p ChallengePurpose, id uuid.UUID, now time.Time) (bool, error)
	Delete(ctx context.Context, userID uuid.UUID, p ChallengePurpose, id uuid.UUID) error
	DeleteExpired(ctx context.Context, before time.Time) (int64, error)
}
type CodeHasher interface { Generate() (string, error); Hash(challengeID uuid.UUID, code string) string }
type NoticeKind string // NoticePasswordChanged, NoticeEmailChanged, NoticeAccountDeleted
type Notifier interface {
	Enabled() bool
	SendCode(ctx context.Context, to string, p ChallengePurpose, code, locale string) error
	SendNotice(ctx context.Context, to string, k NoticeKind, locale string) error
}
func NormalizeCode(raw string) (string, bool) // strips spaces and hyphens, maps full-width digits, wants 6 digits
```

- Produces, app: `sendCode(ctx, user, purpose, email, locale) error` and `checkCode(ctx, userID, purpose, rawCode) (domain.Challenge, error)`. `checkCode` commits the spent attempt on its own; the caller then calls `Consume` inside the transaction that applies the effect.
- Produces, error codes: `CODE_INVALID` (meta `attemptsLeft`), `CODE_EXPIRED`, `CODE_ATTEMPTS_EXCEEDED`, `CODE_COOLDOWN` (429, meta `retryAfterSeconds`), `EMAIL_NOT_CONFIGURED` (503), `EMAIL_SEND_FAILED` (503).
- Produces, config: `RESEND_API_KEY`, `EMAIL_FROM`, `SUPPORT_EMAIL`. Key without sender, or the reverse, is a startup error. Wiring picks Resend when both are set, the log notifier in `development`, else the disabled one plus one startup warning.

- [ ] **Step 1: Failing tests for `NormalizeCode`:** `"123456"`, `" 123 456 "`, `"123-456"`, `"１２３４５６"` give `"123456"`; `"12345"`, `"1234567"`, `"12a456"`, `""` are refused.
- [ ] **Step 2: Failing app tests** with fake repo, notifier and clock: 5 wrong codes then `CODE_ATTEMPTS_EXCEEDED` even for the right code; right on the 5th attempt works; expired at 30:00 exactly; a second send at 59s gives `CODE_COOLDOWN` with `retryAfterSeconds: 1`, at 60s it sends and the old code is dead; a failed send deletes the challenge, returns `EMAIL_SEND_FAILED`, and an immediate retry sends; a code for one purpose is refused for another.
- [ ] **Step 3: Implement.** Codes from `crypto/rand` without modulo bias. HMAC key: HMAC-SHA256(JWT secret, `"ezcv/email-code/v1"`); input is the challenge id and the code; compare in constant time.
- [ ] **Step 4: Integration tests:** 20 parallel `SpendAttempt` calls succeed exactly 5 times; two parallel `Consume` calls give one true; two parallel `Start` calls give one ok.
- [ ] **Step 5: Mail.** `POST https://api.resend.com/emails`, bearer key, `from,to,subject,text,html`, 8-second timeout, any non-2xx is an error carrying the status but no address or body. Test with `httptest`. Render test over every kind × six locales: non-empty subject, text and HTML; the code appears in both; no `<a` tag in code messages; unknown locale falls back to `en`; the support address appears in notices only when set; values are HTML-escaped. HTML is one simple inline-styled column with the code in large spaced digits.
- [ ] **Step 6:** Maintenance deletes challenges expired more than 24 hours ago and reports `emailChallengesDeleted`. Full verification as in Task 1, commit.

### Task 3: Confirm email and reset password endpoints

**Files:**
- Create: `identity/app/{verification.go,password.go}`, `identity/delivery/http/{verification_handler.go,password_handler.go}`, tests
- Modify: `identity/app/service.go`, `identity/delivery/http/handler.go`, repository and queries, `wiring/app/app.go`

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces, under `/api/v1/auth` (JSON, camelCase):
  - `POST /register` accepts `locale`; the response gains `verificationSent: bool`
  - `POST /email/verification/send` `{locale}` → 204; `POST /email/verification/confirm` `{code}` → user
  - `POST /password/forgot` `{email, locale}` → 202 `{}`; `POST /password/reset` `{email, code, newPassword}` → 204
  - user JSON gains `emailVerified: bool` and `emailServiceEnabled: bool`; `GET /me` also gives `pendingEmail: string|null`, `resendAvailableAt: string|null` (the live confirm code only) and `pendingEmailResendAvailableAt: string|null` (the live change code only)
- Produces, app: `EmailConfirmationRequired(ctx, userID) (bool, error)`: true when the notifier is enabled and a registered user is unconfirmed. Port `domain.AgentAccessRevoker interface { RevokeAllByUser(ctx, userID) error }`.
- Produces, error codes: `EMAIL_ALREADY_VERIFIED` (409), `RESET_CODE_INVALID` (422), `EMAIL_LIMIT` (429). Guests calling the send or confirm endpoints get 403 `REGISTRATION_REQUIRED`.

- [ ] **Step 1: Failing service tests.** Register sends one code to the new address and succeeds with `verificationSent: false` when sending fails or email is off; confirm sets `EmailVerifiedAt` once, and a second confirm gives `EMAIL_ALREADY_VERIFIED`; existing users start unconfirmed.
- [ ] **Step 2: Failing reset tests.** Success changes the hash, confirms the email, deletes refresh tokens, moves the cutoff and revokes agent tokens in one transaction, then sends the password notice; if any part fails nothing changes and the code stays usable while attempts remain. Unknown address, guest, wrong, expired, used and exhausted all return `RESET_CODE_INVALID`. An invalid new password is reported before the code is checked, identically for known and unknown addresses.
- [ ] **Step 3: Implement service and handlers.** Limits live in the handlers with the existing policies (names `email_ip`, `email_verify_hour`, `email_verify_day`, `email_reset_hour`, `email_reset_day`; reset keys on the normalized address). An exceeded per-address reset limit, a cooldown and a failed send still answer 202, and the failure is logged without the address. An exceeded IP limit is 429 for every address. Code checks are limited to 30 per 15 minutes per IP (`email_code_ip`).
- [ ] **Step 4: Failing handler test, then implement:** `forgot` and `reset` take at least 1 second (injectable in tests) and give byte-identical status and body for known and unknown addresses.
- [ ] **Step 5: Integration test** through the real router: register, confirm, reset; then the old access token is refused on `/api/v1/auth/me` (fresh cache) and `/mcp`, the old password fails, the new one signs in.
- [ ] **Step 6:** Full verification, commit.

### Task 4: Account changes

**Files:**
- Create: `identity/domain/username.go`, `identity/app/{profile.go,email_change.go,account_deletion.go}`, `identity/infra/username_repo.go`, `identity/delivery/http/account_handler.go`, tests
- Modify: `identity/app/password.go`, queries, routes, `wiring/app/app.go`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces, under `/api/v1/auth`, registered users only (guests: 403 `REGISTRATION_REQUIRED`):
  - `PATCH /profile` `{name?, username?}` → user
  - `POST /email/change` `{newEmail, currentPassword, locale}` → user with `pendingEmail`; `POST /email/change/resend` `{locale}` → 204; `POST /email/change/confirm` `{code, locale}` → user; `DELETE /email/change` → 204
  - `POST /password/change` `{currentPassword, newPassword, locale}` → auth session response; `POST /sessions/revoke-others` → auth session response
  - `POST /account/delete` `{currentPassword, locale}` → 204
- Produces, domain: `ValidateUsername(string) error`.
- Produces, error codes: `USERNAME_INVALID`, `USERNAME_RESERVED` (422), `USERNAME_TAKEN` (409), `USERNAME_CHANGE_LIMIT` (429), `EMAIL_TAKEN` (409), `EMAIL_UNCHANGED` (422), `CURRENT_PASSWORD_WRONG` (403).

- [ ] **Step 1: Failing username tests.** Valid: `an`+one more character at 3, 40 characters, `nguyen-an`. Refused: 2 and 41 characters, `-an`, `an-`, `a--n`, `Nguyen`, `an_b`, `guest-abc`, each reserved name. An unchanged old-style name is accepted when only the name changes. The fourth distinct name released within 30 days is refused; taking back an own former name works.
- [ ] **Step 2: Implement.** In one transaction: lock the user row; take `pg_advisory_xact_lock` on both the old and the new name in sorted order; refuse a name another user holds now or held before; update; record the old name (upsert `released_at`). Rows for names the user takes back stay; lookups prefer the current holder.
- [ ] **Step 3: Integration tests.** Two users claiming one free name at once: one wins, the other gets `USERNAME_TAKEN`. A releases `x` while B claims `x`: B never gets it.
- [ ] **Step 4: Failing tests, then implement email change.** Current password checked first; taken address refused at request and again at confirm (unique violation → `EMAIL_TAKEN`); the old address stays in use until confirmed; confirming sets the address and `EmailVerifiedAt`, removes any pending confirm or reset challenge for the user, and notifies the old address only if it had been confirmed. Cancel makes the code useless.
- [ ] **Step 5: Failing tests, then implement** password change and revoke-others through `restartSessionsInTx`: the returned session works, all others stop, agent tokens stay; password change sends a notice.
- [ ] **Step 6: Failing tests, then implement deletion.** Wrong password deletes nothing. Success removes the user row; an integration test counts zero rows left in `documents`, `document_versions`, `job_applications`, `agent_tokens`, `agent_audit_logs`, `refresh_tokens`, `email_challenges`, `former_usernames`. The notice goes out after commit. Stored idempotency responses of that user are deleted too if the table identifies the user.
- [ ] **Step 7:** Current-password checks share the policy `current_password`, 10 per 15 minutes per user. Notices are best-effort and never fail the request. Full verification, commit.

### Task 5: Public links

**Files:**
- Modify: `backend/internal/modules/document/{domain/document.go,app/service.go,infra/queries.sql,infra/postgres_repo.go}`, sqlcgen, `wiring/app/app.go`, tests

**Interfaces:**
- Consumes: `EmailConfirmationRequired` (Task 3), `former_usernames` (Task 1).
- Produces: `docdomain.EmailConfirmation interface { EmailConfirmationRequired(ctx, userID) (bool, error) }`; error `EMAIL_NOT_VERIFIED` (403) when switching private → public; `GET /public/{username}/{slug}` with a former name answers 404 `USERNAME_CHANGED` with top-level `username` (the current one).

- [ ] **Step 1: Failing tests.** Unconfirmed: private → public refused; `isPublic: true` on an already public document with a new share password or slug accepted; public → private accepted; other edits accepted. Confirmed, or email off: accepted. Guest message unchanged.
- [ ] **Step 2: Implement** in `UpdateWithSnapshot`. Ask the port before the transaction and only when `IsPublic` is true; decide inside it against the locked row.
- [ ] **Step 3: Failing integration tests, then implement the lookup.** Former name + slug of a public document, with or without a share password and before the password is asked, gives `USERNAME_CHANGED`; former name with a private, deleted or unknown slug gives the ordinary not-found answer; a current name always wins over a former one.
- [ ] **Step 4:** Full verification, commit.

### Task 6: Sign-up confirmation and forgotten password screens

Merge `feat/m3-relayout` first; needs its Task 10 (auth pages).

**Files:**
- Create: `frontend/src/components/code-field/{code-field.tsx,code-field.module.css,index.ts}`, `src/lib/account-code.ts` (+ test), `src/lib/auth/account-errors.ts` (+ test), `src/features/auth/actions/account.action.ts`, `src/features/auth/components/{verify-email-form.tsx,forgot-password-form.tsx}`, `src/features/auth/hooks/use-resend-timer.ts`, `src/app/(auth)/{verify-email,forgot-password}/page.tsx`
- Modify: `contracts/auth.contract.ts`, `features/auth/actions/auth.action.ts`, login and register forms and pages, `proxy.ts`, `/dev/ui`, `ref-props.typecheck.ts`, messages `workspace.auth`

**Interfaces:**
- Consumes: the endpoints of Tasks 3 and 4.
- Produces: `CodeField` (one real `<input inputMode="numeric" autoComplete="one-time-code" maxLength≥11>` styled as six cells; props as `TextField`'s value, label, description, `errorMessage`, `onComplete(code)`); `normalizeCode(raw: string): string | null`, the same rules as the backend; `accountErrorKey(code: string): string` mapping every backend code of Tasks 2–5 to a message key, unknown → a general one; `callAccountApi(path, init)` server helper returning `{ ok: true, data } | { ok: false, code, meta }`; `runWithFreshSession(action)` client helper: on `UNAUTHORIZED`, refresh through `apiClient('/auth/me')` and retry once; `useAccount()` hook giving `/auth/me` and refetching on window focus and on the auth broadcast; `AuthUserSchema` gains `emailVerified`, `emailServiceEnabled` (default false), `pendingEmail`, `resendAvailableAt`, `pendingEmailResendAvailableAt` (nullable, optional).

- [ ] **Step 1: Failing tests** for `normalizeCode` (Task 2's cases), `accountErrorKey` (every code has a key present in all six locales), and `runWithFreshSession` (retries exactly once).
- [ ] **Step 2: Build `CodeField`** and its catalog entry. Paste, autofill, deletion and screen readers behave as for one text input; submits by itself once on the sixth digit; no cell overflow at 320px.
- [ ] **Step 3: Register** passes the locale and, when email is on and the account unconfirmed, goes to `/verify-email?redirectTo=…`; otherwise where it goes today. `EMAIL_TAKEN` shows a link to `/forgot-password`. Password limits become 8 characters and 72 bytes.
- [ ] **Step 4: `/verify-email`:** heading "Xác nhận email của bạn", the address, `CodeField`, "Xác nhận", "Gửi lại mã" with a countdown taken from `resendAvailableAt` so it survives a reload, "Đổi email" (to `/settings/account?edit=email`), "Để sau". When no code is live (older accounts), it offers "Gửi mã" instead. Opening or reloading never sends. Already confirmed: say so and continue. Guest or signed out: to `/login`. A confirmation finished in another tab counts as success here.
- [ ] **Step 5: `/forgot-password`:** step one, the address, prefilled from the sign-in form when typed (kept in `sessionStorage`, not in the URL); step two on the same page, `CodeField`, new password with reveal, resend with countdown, "Dùng email khác". The step survives a reload within the tab. Success goes to `/login?reset=1`, which shows that the password was changed, other devices were signed out, and AI agents must be reconnected. `EMAIL_NOT_CONFIGURED` is explained on the page. Link "Quên mật khẩu?" under the password on the sign-in form.
- [ ] **Step 6:** `npm run lint && npm run typecheck && npm test && npm run build`, look at both pages in a browser at 390px and 1280px in light and dark, commit.

### Task 7: Account page

Needs the relayout's Task 1 (workspace shell).

**Files:**
- Create: `frontend/src/app/(workspace)/settings/account/page.tsx`, `src/features/account/{index.ts,components/{account-view,profile-card,email-card,security-card,delete-account-card,change-email-dialog,change-password-dialog,delete-account-dialog}.tsx,account.module.css,lib/username.ts,lib/__tests__/username.test.ts}`
- Modify: account menu, `proxy.ts` (registered only), `lib/auth/client-session.ts`, metadata and messages (`workspace.account`)

**Interfaces:**
- Consumes: Task 6's helpers and the endpoints of Task 4.
- Produces: `/settings/account`, `?edit=email` opening the email dialog; broadcast event kind `'profile'` that makes other tabs re-read the session.

- [ ] **Step 1: Failing test** for `usernameProblem(value): 'length' | 'format' | 'reserved' | null` with Task 4's cases.
- [ ] **Step 2: Build the four cards** as sketched in the spec, on `PageHeader` "Tài khoản". The username field shows the resulting link with the site's real origin; before saving a changed username, a line says old links keep working and lead to the new one. Save is disabled until something changed; field errors appear at the field; success is a snackbar.
- [ ] **Step 3: Email card:** address with "Đã xác nhận" or "Chưa xác nhận" (icon and text) and "Xác nhận"; a pending address with "Nhập mã", "Gửi lại", "Hủy". The dialog has two steps, address with current password, then code, and can resume at the second.
- [ ] **Step 4: Security card:** password dialog with current and new password; "Đăng xuất thiết bị khác" asks first. Both set the returned session's cookies in the Server Action and keep "Ghi nhớ đăng nhập" as it was.
- [ ] **Step 5: Delete card:** the dialog lists what is lost with real counts, asks for the password, and its button names the act ("Xóa vĩnh viễn"). Success clears cookies and workspace data as sign-out does, broadcasts, and goes to `/`.
- [ ] **Step 6:** Tokens never reach browser JavaScript: responses with sessions are read only in Server Actions. Entry "Tài khoản" in the avatar menu for registered users. Checks of Task 6 Step 6, commit.

### Task 8: Notice, share dialog and moved links

Needs the relayout's Tasks 5 and 11; if either has not landed, change the screen as it is and note it in the ledger.

**Files:**
- Create: `frontend/src/components/workspace-shell/confirm-email-notice.tsx` (+ CSS)
- Modify: workspace shell, dashboard share dialog, `features/public-viewer`, messages

**Interfaces:**
- Consumes: `useAccount()`, `EMAIL_NOT_VERIFIED`, `USERNAME_CHANGED`.

- [ ] **Step 1: Notice** in workspace pages when registered, unconfirmed and `emailServiceEnabled`: one sentence, "Xác nhận" to `/verify-email?redirectTo=<here>`, and a close button remembered in `sessionStorage` per user. Never in the editors, never before the account is known, no layout jump on other pages.
- [ ] **Step 2: Share dialog:** for such a person a private document's public switch is off and disabled, with the reason and a "Xác nhận email" link. A public document keeps every control. The server's `EMAIL_NOT_VERIFIED` is shown the same way if it still arrives.
- [ ] **Step 3: Failing test, then implement** in the public viewer: `USERNAME_CHANGED` replaces the URL with `/r/<username>/<slug>`, keeping query and hash, without asking for a password first, and at most once so a loop is impossible.
- [ ] **Step 4:** Checks of Task 6 Step 6, commit.

### Task 9: Documentation, firewall and end-to-end check

**Files:**
- Modify: `docs/01-product-overview.md`, `docs/03-core-flows.md`, `docs/04-data-and-api.md`, `docs/05-dev-and-deploy.md`, `README.md` if it lists features, `.env*.example`, `compose*.yml` (pass the three settings), `deploy/vercel/firewall-rules.sh`, `backend/AGENTS.md` where it names the user check

- [ ] **Step 1: Documents** in Vietnamese like the rest: new flows, tables, endpoints, settings; in `docs/05` the owner's steps from the spec in order, including forwarding `hotro@<domain>`, migration 0009 before deploying, a real test email, and how long backups keep deleted accounts.
- [ ] **Step 2: Firewall script:** rate rules for the new auth API paths and the `/forgot-password`, `/verify-email` and `/settings/account` Server Action posts, in the script's existing pattern.
- [ ] **Step 3: End-to-end** on a local stack with the log notifier, in Vietnamese and English, 390px and 1280px: register → confirm; skip → notice → share refused → confirm → share works; forgotten password; change email; rename and open the old link of a password-protected CV; change password with a second browser signed in; delete the account. Record what was run and seen. Fix what is broken.
- [ ] **Step 4:** Full backend and frontend verification, commit.
