# Account and identity — design

Date: 2026-12-25 · Status: the owner answered the open questions and asked for
it to be built without waiting; they review the result afterwards

Marks used below: **[owner]** the owner decided it. **[call]** the author's decision, open to correction.
Unmarked text is a fact about the project or follows from a marked decision.

## Intent

The owner wants to take EzCV to production and sell prepaid AI credits (packs from about 1 USD) to cover
hosting. Before that, accounts must be real: today anyone can register with a mistyped address or someone
else's, a forgotten password means a lost account, and nobody can see or change their own details. The
owner asked for email confirmation, forgotten password, and editing of personal details, built before the
credits. They first considered a code, a button in the email, or both, and settled on a **6-digit code**.

## Goals

- A registered person can prove their email address with a 6-digit code sent to it.
- A person who forgot their password can get back in on their own.
- A person can see and change their name, username, email and password in one place.
- A person can delete their account and everything in it.
- Later projects (AI credits) can ask one question of the backend: is this user's email verified?

## Non-goals

- Pricing, payments, AI credits, trial credits: the next project, with its own design.
- Links or buttons in emails that confirm something: codes only **[owner]**. Changed on 2026-12-26 for the
  password reset, whose email has a button besides the code **[owner]**.
- Google or other social sign-in, two-factor sign-in, passkeys.
- Profile photo upload; the avatar stays initials. A list of signed-in devices.
- Contact details (phone, address, links) on the account. Those live in each CV, as today.
- Marketing or reminder emails.
- Changing guest mode, guest upgrade, guest merge, or what guests may do.

## Anti-goals

- Someone registers and cannot get into the app because an email is late or in spam.
- A CV link already sent to an employer stops working because of an account change.
- The forgotten-password screen tells a stranger whether an address has an account.
- A person who takes over an account by reset leaves the previous intruder still signed in.

## Approaches

- **A. Extend the existing Go identity module, send email through Resend — chosen [owner].** No account
  migration; guest mode, guest merge, agent tokens and self-hosting keep working. Cost: we own the code
  security.
- **B. Move to Supabase Auth.** Codes, links and resets come ready-made and social sign-in is easier later.
  Rejected: sign-in, guest mode and merge would be rebuilt and accounts migrated, a separate email service
  is still required (the built-in one sends 2 messages an hour, to project members only), and self-hosting
  gets heavier.
- **C. A hosted login service such as Clerk.** Ready-made screens. Rejected: the same migration, another
  company holding user data, and a possible extra bill, against the goal of only covering hosting.

## Constraints

- Backend rules in `backend/AGENTS.md`: layer directions, unit of work, sqlc, no background goroutines,
  outbound calls and bcrypt outside transactions, idempotent expand-only migrations (next number: 0009),
  migrate before deploy.
- Frontend rules in `frontend/AGENTS.md`: Material 3 components, contracts in Zod, Server Actions or
  `apiClient`, no React Aria on light pages.
- All six locales at parity (vi, en, zh-CN, zh-TW, ja, ko), emails included.
- WCAG 2.2 AA, 48px touch targets, usable from 390px wide.
- **Order with the Material 3 relayout (in progress on `feat/m3-relayout`).** That work rewrites the
  workspace shell and account menu (its Task 1), the share dialog (Task 5), the sign-in and register pages
  (Task 10) and the public CV viewer (Task 11). Backend work here can start at once; screens here start
  after those tasks have landed, and build on them.
- Sending email to users needs a domain the owner controls. Resend's free plan allows 3,000 emails a month
  and 100 a day.

## Behaviour

### Registering and confirming the email

1. Registering signs the person in immediately, as today, and sends one email. **[owner]**
2. They land on the confirm screen, which names the address and offers: a code field, "Gửi lại mã",
   "Đổi email", and "Để sau". "Để sau" and a successful confirmation both continue to where registration
   was heading (`redirectTo`, else the dashboard). **[call]**
3. If sending failed, registration still succeeds; the screen says the email could not be sent and offers
   to send again. **[call]**
4. The email holds a 6-digit code to type on that screen. **[owner]** The screen can be reopened at any time
   from the notice below or the account page; opening it does not send another email by itself. **[call]**

```
┌────────────────────────────────────┐
│ Xác nhận email của bạn             │
│ Đã gửi mã 6 số tới an@gmail.com    │
│                                    │
│   [ _  _  _  _  _  _ ]             │
│   [ Xác nhận ]                     │
│                                    │
│ Gửi lại mã (còn 42 giây)           │
│ Đổi email            Để sau        │
└────────────────────────────────────┘
```

### What an unconfirmed account can do **[owner]**

Everything a registered account does today, except:

- **turn on a public link** for a document;
- (next project) receive trial AI credits or buy credits.

Rules for the public link **[call]**: only switching from private to public is refused. The rule sits in the
shared document update, so an agent (MCP) tool that gains this ability later is covered too; none has it
today. A document that is already public stays public and its other settings
(password, slug) stay editable. The share dialog explains why and leads to the confirm screen. Guests keep
today's rule and message.

A quiet notice in the workspace pages (not in the CV and letter editors) reminds the person to confirm and
opens the confirm screen. It can be dismissed until the next browser session. **[call]**

Accounts that exist before this ships count as unconfirmed: nothing is taken from them, no bulk email is
sent, they see the notice, and their public links stay on. **[call]**

### Forgotten password

1. "Quên mật khẩu?" on the sign-in page asks for the email address.
2. The answer is always the same: if the address has an account, an email is on its way. Status, body and
   response time do not reveal whether it exists (pad to a fixed minimum duration, since sending is
   synchronous). A delivery failure is logged, not shown. **[call]**
3. The next step takes the 6-digit code and a new password together. **[call]**
   Every failure on this screen (wrong code, expired, used, too many attempts, no such account) gives one
   message: the code is wrong or has expired, request a new one. Detailed messages would reveal whether the
   address has an account. **[call]**
4. Success ends every session of that account, revokes its agent tokens (PAT and pairing), marks the email
   confirmed (they have just proved it), and sends them to sign-in with a message saying so and that AI
   agents must be reconnected. Signing in keeps the normal guest-merge choice. **[call]**

This is also how a person recovers an address someone else registered first: the reset removes that other
person. The register form, when it says the address is taken, links to the forgotten-password screen.
**[call]**

### The account page

New page "Tài khoản" at `/settings/account`, for registered users, opened from the avatar menu. Guests are
sent to register, as on `/settings/integrations`. **[call]**

```
Tài khoản
┌ Hồ sơ ───────────────────────────────────────┐
│ (NA)  Họ tên          [ Nguyễn An        ]   │
│       Tên người dùng  [ nguyen-an        ]   │
│       ezcv.vn/r/nguyen-an/…                  │
│                                  [ Lưu ]     │
├ Email ───────────────────────────────────────┤
│ an@gmail.com   ✓ Đã xác nhận   [ Đổi email ] │
├ Bảo mật ─────────────────────────────────────┤
│ Mật khẩu                    [ Đổi mật khẩu ] │
│ Thiết bị khác      [ Đăng xuất thiết bị khác]│
├ Xóa tài khoản ───────────────────────────────┤
│ Xóa vĩnh viễn CV, thư, đơn    [ Xóa… ]       │
└──────────────────────────────────────────────┘
```

(The domain in the sketch is an example; the page shows the site's real origin.)

- **Name:** 2–100 characters, not bytes, the same at sign-up. Changing it does not touch any CV.
- **Username:** 3–40 characters, lowercase letters, digits and single hyphens, not starting or ending with
  a hyphen; `guest-…` and a short reserved list (admin, api, support, ezcv and the like) are refused.
  Existing names outside these rules stay valid until changed. At most 3 changes in 30 days. **[call]**
- **Old links keep working [owner approved the proposal]:** `/r/<old name>/<slug>` redirects to the current
  address, including for password-protected CVs, before the password is asked. An old name stays reserved
  for its owner, who may take it back even when the rules above would refuse it today; nobody else can claim it. The page tells people this before saving.
- **Email change:** asks for the current password and the new address, then sends a code to the
  **new** address. The account keeps the old address until the new one is confirmed; the page shows the
  pending address with "Gửi lại" and "Hủy". On success the new address is confirmed and a notice goes to
  the old one if that had been confirmed. An address already in use is refused, checked again at the moment
  of confirming. "Đổi email" on the confirm screen is this same flow. **[call]**
- **Password change:** current password, new password. Other sessions end, this one continues, agent tokens
  stay, and a notice is emailed. A change of email that waits for its code is called off, here and at a
  password reset, or whoever was just signed out could still finish it. **[call]**
- **Đăng xuất thiết bị khác:** ends every other session, keeps this one. Ordinary sign-out keeps today's
  behaviour. **[call]**
- **Delete account [owner]:** a dialog says what will be lost, asks for the current password, and has a clearly
  destructive button. It deletes the account with its CVs, letters, versions, applications, public links and
  agent tokens at once, with no undo and no 30-day trash, signs the person out, clears this browser's
  workspace data and sends a final notice. The email address and the usernames become free again. Database
  backups keep the data until they expire; `docs/05` says so. **[call]**

After any change, the name, username and email shown in the app update at once, in other open tabs too.

### Rules for codes **[call]**

| | Confirm / change email | Reset password |
|---|---|---|
| Valid for | 30 minutes | 30 minutes |
| Wrong codes allowed | 5, then a new email is needed | 5, then a new email is needed |
| Wait between emails | 60 seconds | 60 seconds |
| Limit per account | 5 an hour, 10 a day | 3 an hour, 10 a day |
| Limit per IP address | 10 an hour | 10 an hour |
| Limit for the whole service | 80 a day (`EMAIL_DAILY_CODE_LIMIT`), sign-up included | none |

- One-time use. A new email cancels the earlier code of the same kind.
- Codes come from a cryptographic random source and are stored only as a keyed hash (HMAC with a key
  derived from the server secret, bound to the request), because a plain hash of six digits is reversed
  instantly.
- Wrong attempts are counted atomically, so parallel guesses cannot exceed five.
- Codes and full email addresses never appear in logs, except in the development mode below.
- The hourly and daily limits use the existing Postgres rate limiter. The 60-second wait comes from the
  time of the last email request, because the limiter counts in fixed windows and cannot say how long is
  left. For reset, a per-account limit or the wait still shows the standard answer.
- The limit for the whole service keeps a flood of sign-ups from using up the mail provider's day, so that
  resets and notices, which it never stops, still go out. Over it a sign-up succeeds without its email, and
  the other requests say that no mail can be sent right now and when to try again. **[call]**
- Limits per email address are stored under a keyed hash of the address.
- If sending fails, the request is dropped, so the person can try again at once.
- Checks of the current password (password, email, delete) are limited to 10 per 15 minutes per account.
- Expired requests are deleted by the existing maintenance job.

### Ending sessions properly

Access tokens last 30 minutes, so deleting refresh tokens alone would leave an intruder signed in for up to
half an hour. Password reset, password change and "sign out other devices" must therefore also reject
access tokens issued earlier, within the 30-second window the existing user check already caches. That
check returns only "user exists" today and must carry the cutoff time too. `/mcp` also accepts ordinary
access tokens without any user check, so the same rejection is added there. The
session that made the change receives fresh tokens and is not signed out. **[call]**

The two endpoints that answer with such tokens take the access token only from the `Authorization` header,
which the Server Actions send. The browser's HttpOnly cookie is not enough, or a script in the page could
read the new tokens from the answer. For the same reason sign-up and sign-in recognise a guest only by that
header. **[call]**

### Emails

Six messages, plain text and simple HTML, in the interface language at the time of the request: confirm
email, confirm new address, reset password, "your password was changed", "your email was changed", "your account was
deleted". Each says what happened and what to do if it was not you, and contains no CV content. The notices
name the support address when one is set **[owner]**; without it they promise no help. The notices are best-effort:
failing to send one never undoes the change. Each has 2 seconds of its own, whatever time the request has left. **[call]**

### Email service and configuration

- The backend sends through Resend's HTTP API behind a small interface, so another provider can replace it.
  Requests have a short timeout. Click and open tracking stay off, because they rewrite links. **[call]**
- Settings: `RESEND_API_KEY`, `EMAIL_FROM`, and the optional `SUPPORT_EMAIL`, meant to be an address on the
  owner's domain that forwards to their mailbox. `EMAIL_FROM` must be a valid address and
  `EMAIL_DAILY_CODE_LIMIT` (80 by default) a whole number from 1, or the API does not start.
- **Development without a key:** the message with its code is written to the log. **[call]**
- **Staging or production without a key** (self-hosted copies, or before the domain is ready): the API
  starts and logs a warning; the public-link restriction and the confirm notice are off, and the
  forgotten-password and change-email screens say that email is not set up on this server. Setting the key
  turns everything on. **[call]**
- The credits project must refuse to sell while email is not configured.

## Data

- `users`: when the email was confirmed (null = not), and the time before which sessions are invalid.
- Email requests, at most one per user and kind: target address, code hash, attempts, sent, expiry and used
  times.
- Former usernames: name, owner, when released. Unique across current and former names, held under
  concurrent changes.
- New tables get row-level security enabled with no policy and no grant to `ezcv_user_scope`, like
  `refresh_tokens`.
- `/auth/me` and the session responses gain an "email confirmed" flag. The app reads it from the server;
  the browser cookie is only a display cache and never decides a permission. The document module learns
  it through a port wired in `wiring/app`, as with the existing document owner check.

## Errors and wording

New and changed calls return stable codes. Except on the reset screen (one message, see above), the app
shows translated messages for wrong code (with attempts left), expired, used, too many attempts, wait before resending (with seconds), name taken, address taken,
wrong current password and email not set up. The new password forms use the backend's real limit (8
characters to 72 bytes); the register form, which today claims 128, is corrected to match.

## Testing

- Unit tests for every rule in the tables above, using a fake mail sender and a fake clock.
- Integration tests (Postgres) for: parallel wrong codes, one-time use under two simultaneous requests, two
  people claiming one username, address taken between request and confirmation, token rejection after
  reset, old-name redirect.
- Forgotten password gives the same status and body for known and unknown addresses, at the request step and
  at the code step.
- After a reset, an old access token is refused on `/api/v1` and on `/mcp`.
- Browser check of the main paths, in Vietnamese and English, at phone and desktop width: register →
  confirm by code; reset; change email; rename and open an old link;
  delete the account.

## Documentation and owner setup

Update `docs/01`, `03`, `04`, `05`, the environment examples, and the Vercel firewall script for the new
paths. `docs/05` gets the owner's steps: have a domain, add it to Resend, put the DNS records (SPF, DKIM) in
Cloudflare, create a forwarding support address, set the variables in Vercel, apply migration 0009 before deploying, send a real test email.

## Left to the builder

Endpoint names and shapes, table and column names, component split, copy in the other five locales, the
exact reserved-name list, the minimum duration for the reset answer, and visual details within the Material
3 system.
