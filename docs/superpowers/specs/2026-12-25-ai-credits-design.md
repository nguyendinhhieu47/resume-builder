# Prepaid AI credits — design

Date: 2026-12-25 · Status: the owner chose the direction and asked for it to be built without waiting; they
review the result afterwards

**[owner]** = decided by the owner. **[call]** = the author's decision, open to correction.
Builds on `2026-12-25-account-identity-design.md` (confirmed email, account page, deletion).

## Intent

The owner wants EzCV to earn enough to pay for its hosting, nothing more **[owner]**. People who pay get AI
that simply works, instead of finding and pasting an API key that is forgotten on every reload.

Target: about 27–52 of the smallest packs a month covers Vercel Pro (20 USD), if one request costs 200–500đ
of AI. That cost is an estimate; this design measures the real one.

## Goals

- One press uses real AI: chat, rewriting, cover letter, CV review. No key, no model choice.
- Buying takes one bank transfer by QR; credits arrive by themselves.
- The owner can never get a surprise AI bill.
- Every đồng received and every credit spent can be traced.

## Non-goals

- Subscriptions or automatic renewal **[owner]**, cards, foreign payments, discount codes, invoices.
- An admin website. Two command-line tools cover the rare manual case.
- Changing what is free today: editing, templates, PDF, ATS score, sharing, own API key, AI agents (MCP).
- Credits through MCP.

## Anti-goals

- Someone pays and gets nothing, and nobody notices.
- A guest or a script spends the owner's AI money.
- A person loses a credit because the AI failed.
- Paid AI quietly returns canned text.

## Approaches

- **A. 30-day pass, paid once.** Simple, but the clock runs while people wait for interviews.
- **B. Monthly subscription by card.** Steadier income; needs cancellations, failed cards, refunds, and the
  Vietnamese QR services reviewed do not advertise recurring charges.
- **C. Free AI with a quota plus donations.** Least work, income uncertain, owner pays for everyone's AI.
- **Chosen: prepaid credits, bought when needed, never expiring [owner]**, a variant of A.

Payment by SePay **[call]**: it works with personal accounts at ten banks (among them ACB, BIDV, MB, TPBank,
VPBank, VietinBank; not Vietcombank), signs its notifications, and is free up to 50 transactions a month.
The payment provider sits behind a small interface.

## Behaviour

### Packs **[owner: smallest about 1 USD; the rest call]**

| Pack | Price | Credits |
|---|---|---|
| Nhỏ | 25.000đ | 30 |
| Vừa | 59.000đ | 80 |
| Lớn | 99.000đ | 150 |

Credits do not expire. Prices live in one place in the backend; the app reads them from there.

### What a credit is

One credit is one request sent to EzCV AI, however many changes it proposes and whether or not they are
applied. **[call, told to the owner]** Chat message, rewrite, cover letter draft and AI review all cost one.

- The credit is taken before the AI is called. It is **spent** once the first usable text or proposal has
  reached the person (status messages do not count), and **returned** when nothing usable came: failure,
  timeout, empty answer, or Stop pressed before that point. A lost connection counts like Stop. The message
  after a failure says which of the two happened.
- Someone could start and stop for ever on one credit while the owner pays. After 10 returned credits in a
  day, EzCV AI pauses for that account until the next day; the credits stay. **[call]**
- If the server dies midway, a credit held longer than 15 minutes is returned the next time that person's
  balance is read, and by the maintenance job (which runs every 6 hours).
- EzCV AI never falls back to canned text.
- It only runs on a press. The review panel, which today starts by itself for other providers, waits for one.

### Free credits **[call, told to the owner]**

3 credits, once, when the email address is confirmed (accounts already confirmed get them on their next
visit). They are spent before paid ones, and the selector shows which kind is being used. At most 3
accounts per IP address a day receive them. The same mailbox cannot collect them twice: a keyed hash of the
normalised address (without `+tag`, and without dots for Gmail) is remembered, also after the account is
deleted.

### Limits on the owner's cost **[call]**

- **Trial budget:** free credits stop working for the month once they have cost 5 USD; paid ones continue.
- **Total budget:** all EzCV AI pauses for the month at 50 USD, new sales pause too, and buyers are told when
  it resumes. Credits stay untouched. The owner is emailed at 50%, 80% and 100%, so real growth can be met by
  raising the setting.
- **One request** costs at most 0.02 USD (about 520đ, below the 660đ a credit brings in the largest pack).
  Before every AI call the worst case (input size plus a maximum output of 4,096 tokens) is added to what the
  request has cost; if that passes the limit, the request finishes with what it has. The first call always
  fits, because input is bounded: an oversized CV, job description or conversation is shortened, or refused
  before a credit is taken.
- The worst case is also what the budgets count while a call runs, and what they keep if the AI service
  reports no token use, for example after Stop or a timeout.
- Months follow Vietnam time. Both budgets and the token prices are settings.
- The existing per-minute limits stay.

### Who may use EzCV AI

| | EzCV AI | Buy |
|---|---|---|
| Guest | no; invited to register, 3 free credits | no |
| Registered, email not confirmed | no; led to confirm | no; led to confirm |
| Confirmed | while credits last | yes |

The server decides this, never the browser. The owner's AI key is used **only** for EzCV AI, with the
server's own model. Today choosing OpenAI or Gemini without a key silently uses the owner's key, with any
model the browser names, for anyone including guests; that ends. Without their own key those options ask for
one. EzCV AI runs on Gemini, or on OpenAI when only that key is set. For self-hosted copies a setting, off by
default, opens EzCV AI to every session without credits or confirmation; the total budget still holds. A server
address for Ollama set by the owner keeps working as today: that is their own machine.

### In the editor

The AI selector lists "AI của EzCV" first, with the number left ("Còn 27 lượt"), then "Gợi ý theo mẫu", then
the own-key options. It is the default for people who have not chosen otherwise; guests keep today's default.
The number updates after each request. At zero, the composer says so and offers "Mua thêm lượt"; what was
typed stays.

"Tích hợp sẵn" becomes **"Gợi ý theo mẫu (không phải AI)"**, because it is a set of templates. It also stops
inventing results: made-up figures such as "35%" become blanks to fill in, such as "[X%]". **[call]**

The first use of EzCV AI shows one line, also present on the pricing page: the CV content in the request is
sent to Google's Gemini to be processed.

### Buying

```
┌ Mua lượt AI ─────────────────────────────┐
│ Gói Nhỏ · 30 lượt · 25.000đ              │
│   ┌────────┐  Ngân hàng   MB Bank        │
│   │   QR   │  Số tài khoản 0123…  [Chép] │
│   │        │  Số tiền     25.000đ [Chép] │
│   └────────┘  Nội dung EZCV7K2M9PQR [Chép]│
│ Giữ đúng nội dung chuyển khoản.          │
│ ◌ Đang chờ tiền vào… còn 29:12           │
└──────────────────────────────────────────┘
```

1. Pick a pack on `/pricing` or `/settings/credits`; an order with a unique code opens at its own address,
   so a reload or another device shows the same order. An unpaid order for the same pack is reused while it
   is under 30 minutes old.
2. The page checks for the payment by itself and turns into "Đã nhận 30 lượt", with a way back to where the
   person came from. On a phone the details can be copied and the QR saved, since one cannot scan one's own
   screen.
3. After 30 minutes the page stops waiting and says that money already sent will still be counted. If
   too little arrived, it says how much came and how much is missing, with the support address.

### Rules for received money **[call]**

- A transfer counts when its signature is valid, it is incoming, it went to the configured account, and its
  content holds a known order code (case and spaces ignored). The account may appear as the main or the
  virtual account number.
- **Equal or more** than the price: the ordered pack is credited; any excess is listed as needing attention.
  **Late** (after 30 minutes): still credited. **A second transfer** with the same code: credited again, since
  the money came.
- **Needing attention**, nothing credited: less than the price, no known code, a code older than 30 days
  (prices may have changed), or an order whose account was deleted. Each is stored, shown by the command-line
  tool, and **emailed to the support address**, so it cannot go unnoticed.
- A notification can be lost: SePay stops trying after about 33 minutes. When an API token is set, the
  maintenance job reads the last three days of transfers from SePay and handles any it has not seen, by the
  same rules.
- Signatures up to 24 hours old are accepted, so a late or repeated delivery is not lost; the unique bank
  transaction makes repeats harmless.
- Each bank transaction counts once, however often it is reported.
- The order page and the pricing page name the support address for problems and refunds.

### Tools for the owner

`ezcv credits unmatched` lists transfers needing attention. `ezcv credits grant` gives credits to an email
address with a note, optionally settling such a transfer; the same transfer cannot be settled twice. `ezcv credits refund` marks a transfer as
paid back and takes its unspent credits away, never below zero (the money itself is sent by the owner in their
bank).
`ezcv credits report` prints, per month: money received, credits sold, used and returned, AI cost, and average
cost per credit.

### Pages

- **`/pricing`**, public, linked in the header and footer: what is free (everything it is today), the three
  packs, short answers (what is a credit, does it expire, is there a renewal: no, what if the AI fails, which
  data is sent where). For refunds it says to write to the support address, and promises no terms the owner has
  not set.
- **`/settings/credits`** "Lượt AI", from the avatar menu: balance (free and paid), buy, history of purchases
  and use.
- **Home page:** "Miễn phí" and "không gói thuê bao" stay true and stay. The privacy text, which says nothing is
  shared with third parties, gains the exception for AI. Built-in AI is mentioned as an optional paid extra.
- **Account deletion** warns when paid credits would be lost, with their number.

When selling is not set up (no bank account, no signing secret, no email service, or no support address), `/pricing` shows the
packs with "Hiện chưa mua được lượt." and no order can be made. When no AI key is set, EzCV AI is not offered at all.

## Data

- Credit account per user: free balance, paid balance, never negative, free credits granted when.
- Credit history, append-only: change, reason, order or request it belongs to, note. Balance and history change
  in one transaction and always agree.
- AI requests: user, kind, state (held, used, returned), free or paid, model, tokens, cost, times. No CV text.
- Orders: code, pack, price, credits, state, times. Bank transactions: provider's id (unique), amount, content,
  reference, order, state.
- Remembered free-credit addresses: keyed hash only.
- Deleting an account removes the credit account and history. Orders, transactions and AI requests stay without
  the user, for the owner's books.
- As with other system tables: row-level security on, no grant to the user-scope role.

## Structure

A new backend module `billing` owns credits, orders and transactions. The `ai` module gets a port to hold,
settle and return a credit, wired in `wiring/app`, and stays ignorant of money. The AI gateway reports token
use for every kind of call. Migration 0010.

## Settings

`EZCV_AI_MODEL` (default `gemini-3.5-flash-lite`), token prices per million (0.30 and 2.50 USD), the two
budgets, `EZCV_AI_UNLIMITED` (default false), `SEPAY_WEBHOOK_SECRET`, and the receiving bank, account number and
holder. The optional `SEPAY_API_TOKEN` turns on the
safety check. `GEMINI_API_KEY`, `OPENAI_API_KEY` and `SUPPORT_EMAIL` exist already. Partial payment settings are a startup error.

## Testing

- Concurrency against Postgres: 20 simultaneous requests with 1 credit left spend exactly 1; the same bank
  notification twice at once credits once; hold, crash and maintenance return exactly one credit.
- Signature: valid, wrong, missing, older than 24 hours, body changed.
- Start and stop repeated; an AI service that times out, returns no token counts, or an endless answer.
- Every row of the received-money rules; both budgets; every row of "who may use".
- The owner's key is never sent for any request other than EzCV AI, whatever the browser sends.
- Browser: buy with a simulated notification, spend, run out, AI failure, phone and desktop.

## Owner setup (goes into `docs/05`)

Vercel Pro (the free plan is for non-commercial use); a paid-tier Gemini key, because Google may use free-tier
content to improve its products; a bank account used only for
EzCV, linked to SePay (other incoming transfers would each be reported as needing attention); its webhook with HMAC signing and
retry on errors switched on; payment code prefix `EZCV`; one real transfer of the smallest pack before
announcing. Tax and registration duties for selling online are the owner's to check.

## Left to the builder

Endpoint and table names, component split, other-language copy, exact input limits, polling pace.
