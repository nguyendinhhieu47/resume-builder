# Mascot Guide and Donation Board Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** A hand-drawn mascot greets people in the CV builder, walks them through four places, tells them what to write in each section, and holds a donation board where AI credits cannot be bought.

**Architecture:** The drawing (character, doodle boxes, ring) is pure TypeScript that returns SVG paths, in `src/components/mascot/`, free of React Aria, so `/pricing` can use it. What the browser remembers is in `src/lib/mascot/`. Greeting, tips and tour are a pure reducer plus thin components in `features/cv-workbench`; the board is in `features/ai-credits` and gets the account from `GET /billing/packs`, which reads it from three server settings.

**Tech Stack:** Next.js 16 App Router, React 19, next-intl 4, React Aria Components (phone sheet only), CSS Modules, Zod 4, `node --test`; Go backend with chi.

**Spec:** `docs/superpowers/specs/2026-12-26-mascot-guide-design.md`. It holds the Vietnamese texts, which are final. The drawing standard is `docs/superpowers/specs/assets/2026-12-26-mascot-boxes-mockup.html` (called "the mockup" below).

## Global Constraints

- Read `frontend/AGENTS.md` first, and `node_modules/next/dist/docs/` before Next.js code. Frontend commands run in `frontend/`, Go commands in `backend/`.
- `/pricing` never loads React Aria or the editor. `components` and `lib` never import from `features`.
- Every text is in `src/i18n/messages/<locale>/` for vi, en, zh-CN, zh-TW, ja, ko, in the same commit, with the same placeholders. Vietnamese texts are copied from the spec word for word; the others joke in their own way, following the voice table of the spec, and are not word-for-word translations.
- `{you}` is the form of address, `{You}` the same with a capital first letter. Where the spec writes `{đại ca}` / `{Đại ca}` use these.
- No jokes about looks, age, unemployment, sex or region. Rules, "Nên viết" samples and transfer details are serious.
- Sample people and organisations are made up. No insert button for samples.
- The donation account is never written in the code, the docs or a test: tests use `MBBank`, `0123456789`, `NGUYEN VAN A`.
- The mascot never takes the focus by itself, never opens while someone types, and never changes the CV. PDF output does not change.
- Touch targets 48×48px on `(pointer: coarse)`, text contrast AA, a visible fallback in `(forced-colors: active)`, no motion with `prefers-reduced-motion`.
- The mascot is 85px high from 900px, 60px below. The QR is at least 160px wide.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Never stage `.claude/` or an `.env` file that is not an `.example`.

## Review Focus

1. **Esc meant for something else**: a menu, a dialog, a section being renamed, or an input method composing a word (Vietnamese, Chinese, Japanese and Korean typing). Only that thing may close, not the bubble. Task 5.
2. **A target larger than the screen**: the section list on a 360×640 phone. Ring and bubble must stay on the screen with the buttons reachable. Task 7.
3. **Crossing 900px in the middle of the tour** (rotating a tablet): "Mẫu CV" and "Kiểm tra" move from the rail to the bottom bar, and the ring must go to the visible one. Task 7.
4. **Signing out in another tab** while the next person has already answered here: their answer must survive, the old one must not. Task 3.
5. **A donation account typed in groups** (`0123 456 789`): it has to be copied and drawn without spaces. Task 1 (the server takes them out before anybody gets the number).

## Files

| Where | What |
|---|---|
| `backend/internal/platform/config`, `modules/billing/{domain,app,delivery/http}`, `wiring/app` | `DONATE_*` and `donation` in the shop's answer |
| `frontend/src/components/mascot/` | `sketch.ts` (character), `doodle-shapes.ts` (box, ring), `mascot.tsx`, `doodle-box.tsx`, `doodle-button.tsx`, `font.ts`, CSS, `index.ts` |
| `frontend/src/lib/mascot/` | `memory.ts` (store), `use-mascot-memory.ts`, `address.ts`, `use-address.ts` |
| `frontend/src/features/ai-credits/components/donation-board.tsx` | the board |
| `frontend/src/features/cv-workbench/lib/` | `guide-flow.ts` (what is open), `guide-tips.ts` (which tip), `tour-geometry.ts` (ring and bubble places) |
| `frontend/src/features/cv-workbench/hooks/` | `use-guide.ts`, `use-tour-target.ts` |
| `frontend/src/features/cv-workbench/components/guide/` | `mascot-guide.tsx`, `guide-greeting.tsx`, `guide-tip.tsx`, `guide-surface.tsx`, `guide-tour.tsx`, CSS |

---

### Task 1: The server knows the donation account

**Files:**
- Modify: `backend/internal/platform/config/config.go`, `backend/internal/modules/billing/domain/orders.go`, `backend/internal/modules/billing/app/{service,orders}.go`, `backend/internal/modules/billing/delivery/http/order_handler.go`, `backend/internal/wiring/app/{app,warnings}.go`
- Modify: `.env.local.example`, `.env.staging.example`, `.env.production.example`, `compose.yml`, `compose.dev.yml`, `docs/01-product-overview.md`, `docs/04-data-and-api.md`, `docs/05-dev-and-deploy.md`
- Test: `config_test.go`, `domain/orders_test.go`, `app/orders_test.go`, `delivery/http/order_handler_test.go`, `wiring/app/startup_warnings_test.go`

**Interfaces:**
- Produces: `Config.DonateBank, DonateAccount, DonateHolder string`; `app.Settings.Donation domain.BankAccount`; `app.Shop.Donation domain.BankAccount` (zero when not set up); `const domain.DonationText = "Ung ho EzCV"`; JSON `donation: {"bank","account","holder","qrUrl"} | null` in `GET /billing/packs`.

- [x] **Step 1: Write the failing tests**

```go
// config_test.go
func TestLoadDonationSettings(t *testing.T) {
	set := func(bank, account, holder string) {
		t.Setenv("DONATE_BANK", bank)
		t.Setenv("DONATE_ACCOUNT", account)
		t.Setenv("DONATE_HOLDER", holder)
	}
	set("", " ", "")
	if cfg, err := Load(); err != nil || cfg.DonateAccount != "" {
		t.Fatalf("none = %q, %v", cfg.DonateAccount, err)
	}
	set(" MBBank ", " 0123 456 789 ", " NGUYEN VAN A ")
	if cfg, err := Load(); err != nil || cfg.DonateBank != "MBBank" || cfg.DonateAccount != "0123456789" || cfg.DonateHolder != "NGUYEN VAN A" || cfg.PaymentConfigured() {
		t.Fatalf("all = %+v, %v", cfg.DonateAccount, err)
	}
	for name, v := range map[string][3]string{
		"DONATE_BANK": {"", "0123", "A"}, "DONATE_ACCOUNT": {"MBBank", " ", "A"}, "DONATE_HOLDER": {"MBBank", "0123", ""},
	} {
		set(v[0], v[1], v[2])
		if _, err := Load(); err == nil || !strings.Contains(err.Error(), "missing: "+name) {
			t.Errorf("without %s: %v", name, err)
		}
	}
}
```

- `domain/orders_test.go`, `TestQRImageURL_WithoutAmount`: `BankAccount{Bank: "MBBank", Number: "0123456789"}.QRImageURL(0, DonationText)` has the query `acc=0123456789, bank=MBBank, des=Ung ho EzCV, template=qronly` and no `amount` key. The existing test with 25,000 stays as it is.
- `app/orders_test.go`, in `TestSelling`: with `s.Donation = domain.BankAccount{Bank: "MBBank", Number: "0123456789", Holder: "NGUYEN VAN A"}` the shop has this `Donation` when open, with no bank account, with no AI key and with no support address; without the setting it is the zero value.
- `order_handler_test.go`, in the test of `Packs`: `donation` is `nil` without an account; with one it equals `{"bank": "MBBank", "account": "0123456789", "holder": "NGUYEN VAN A", "qrUrl": <QRImageURL(0, DonationText)>}`.
- `startup_warnings_test.go`, `TestNewRouter_WarnsAboutOneAccountForBoth`: the log holds `DONATE_ACCOUNT is also PAYMENT_ACCOUNT` once when both are `0123456789`, not when they differ, not when only `DONATE_*` is set; it never holds the number.

- [x] **Step 2: Run and see them fail**

Run: `go test ./internal/platform/config ./internal/modules/billing/... ./internal/wiring/app`
Expected: FAIL (unknown fields and constant).

- [x] **Step 3: Implement**

`func (c *Config) normalizeDonation() error`, called right after `normalizePayment`; share the "all or none" loop with it instead of copying it. The error is `DONATE_BANK, DONATE_ACCOUNT and DONATE_HOLDER must be set together; missing: …`. `QRImageURL` leaves `amount` out when `amountVND` is 0. `warnAboutSettings` gets the new warning, comparing with `strings.EqualFold`. `selling` does not read the donation.

- [x] **Step 4: Run them again**

Run: `go vet ./... && go vet -tags=integration ./... && go test ./...`
Expected: PASS.

- [x] **Step 5: Settings and docs**

Pass the three variables in both compose files (`DONATE_BANK: ${DONATE_BANK:-}` and so on) and add them, empty and with a one-line comment, to the three examples. `docs/01`: one line about the mascot guide and one about the board. `docs/04` line 205: add `donation`. `docs/05`: three rows after `PAYMENT_HOLDER` in the table of settings, and in 6.12: use an account other than `PAYMENT_ACCOUNT`; the board shows only while nothing is on sale; **remove `DONATE_*` when there is a domain and selling is only paused, because the reason on the board is then untrue**; scan the QR once with a real banking app before going live.

Run: `docker compose -f compose.yml config -q` (skip and say so if Docker is not running).

- [x] **Step 6: Commit** — `feat(billing): the shop names an account for donations`

---

### Task 2: The drawing

**Files:**
- Create: everything under `frontend/src/components/mascot/` listed above, `src/app/dev/ui/_catalog/mascot-section.tsx`
- Modify: `src/styles/tokens.css`, `src/components/__tests__/react-aria-boundary.test.ts` (`LIGHT`), the catalog page in `src/app/dev/ui/`
- Test: `src/components/mascot/__tests__/sketch.test.ts`, `doodle-shapes.test.ts`

**Interfaces:**
- Produces, from `@/components/mascot`:

```ts
type Tone = 'paper' | 'ink' | 'petal' | 'horn' | 'disc' | 'leaf' | 'blush' | 'mouth' | 'tear'
  | 'board' | 'go' | 'soft' | 'dont' | 'do';
interface Stroke { d: string; fill?: Tone; stroke?: Tone; width?: number }
type Pose = 'wave' | 'point' | 'sad';
function sketchPose(pose: Pose, frame: 0 | 1 | 2): Stroke[];                     // sketch.ts
function boxOutline(width: number, height: number, options: { seed: number; stroke: number; tail?: 'left' | 'bottom' }): string; // doodle-shapes.ts
function ringOutline(width: number, height: number): string;                     // doodle-shapes.ts

<Mascot pose={Pose} isTalking={boolean} className? />                            // decoration, aria-hidden
<DoodleBox tone={Tone} stroke={number} seed={number} tail? className? children /> // div
<DoodleButton tone="go" | "soft" onClick … children />                           // native button, takes ref
const doodleFont: { variable: string };                                          // sets --font-doodle
```

- [x] **Step 1: Note the size of `/pricing` before the change**

Run `npm run build`, start it on a free port with `BACKEND_ORIGIN=http://127.0.0.1:9`, fetch `/pricing`, and add up the gzipped size of every `/_next/static/**/*.js` in the HTML, with a small Node script in the scratchpad. Write the number in the commit message body of this task and keep the script for Tasks 4 and 8.

- [x] **Step 2: Write the failing tests**

```ts
const POSES = ['wave', 'point', 'sad'] as const;
const FRAMES = [0, 1, 2] as const;
const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

test('a pose is the same every time, and its frames differ', () => {
  for (const pose of POSES) {
    assert.deepEqual(sketchPose(pose, 0), sketchPose(pose, 0));
    assert.notDeepEqual(sketchPose(pose, 0), sketchPose(pose, 1));
  }
});
test('every line is drawable and has a colour', () => {
  for (const pose of POSES) for (const frame of FRAMES) for (const { d, fill, stroke } of sketchPose(pose, frame)) {
    assert.match(d, /^M/);
    assert.doesNotMatch(d, /NaN|Infinity|undefined/);
    assert.ok(fill || stroke);
  }
});
test('only the sad one cries', () => {
  const cries = (pose: Pose) => sketchPose(pose, 0).some(({ fill }) => fill === 'tear');
  assert.deepEqual(POSES.map(cries), [false, false, true]);
});
test('a box stays within a few pixels of its element, the tail within 24', () => {
  for (const [w, h] of [[40, 32], [320, 48], [340, 520]]) {
    const xs = numbers(boxOutline(w, h, { seed: 5, stroke: 3 })).filter((_, i) => i % 2 === 0);
    assert.ok(Math.min(...xs) >= -6 && Math.max(...xs) <= w + 6, `${w}×${h}`);
    const tail = numbers(boxOutline(w, Math.max(h, 120), { seed: 5, stroke: 3, tail: 'left' })).filter((_, i) => i % 2 === 0);
    assert.ok(Math.min(...tail) >= -24 && Math.min(...tail) < -10);
  }
});
test('nothing is drawn before there is a size', () => {
  assert.equal(boxOutline(0, 0, { seed: 1, stroke: 3 }), '');
  assert.equal(ringOutline(0, 40), '');
});
```

- [x] **Step 3: Run and see them fail**

Run: `node --experimental-strip-types --test "src/components/mascot/__tests__/*.test.ts"`
Expected: FAIL (modules missing).

- [x] **Step 4: Port the drawing**

Take `rng`, `smooth`, `jig`, `line`, `shape`, `head`, `legs`, `body`, `leaf`, `fingers`, `wave`, `point` (without its bubble) and `peek` (here `sad`) from the mockup, `marker` style only; drop `pen`, `crayon`, `scribble`, `hatch`, `sign` and `qr`. Seeds and coordinates stay, so the result looks the same. `boxOutline` is the mockup's `box(el)`; `ringOutline` its `circle`. View boxes: `24 0 152 222` for `wave` and `point`, `36 0 190 138` for `sad`.

Colours are tokens beside `--ezcv-paper` in `tokens.css`, the same in both themes, `--ezcv-doodle-<tone>`: paper `#ffffff`, ink `#1b1b20`, petal `#c79bff`, horn `#ff7b63`, disc `#ffe07a`, leaf `#6cc07d`, blush `#f0657f`, mouth `#e0506a`, tear `#7cc0ff`, board `#fff0bd`, go `#1c3fe7`, soft `#f6d9ff`, dont `#ffd3cb`, do `#c9ecd0`.

- [x] **Step 5: The components**

- `Mascot`: three `<g>` frames. While `isTalking` they alternate as in the mockup's `boil` (0.66s a round) for 6 rounds, about 4 s, and stop on frame 0; the caller restarts it with a new `key`. Under the colours the same lines once more in `paper`, 7px wider: the sticker edge on a dark background.
- `DoodleBox`: measures itself with `ResizeObserver` and draws behind its children. Until measured, without `ResizeObserver` and in `forced-colors` it has a plain 2px border and a filled background. Text is `ink` on every tone, `paper` on `go`. The offset colour is the mockup's: a `paper` box with a tail has a `petal` shadow at 6px.
- `DoodleButton`: at least 48px high on coarse pointers, 36px otherwise; the focus ring is the site's token.
- `font.ts`: `Patrick_Hand` from `next/font/google`, weight 400, subsets `latin`, `latin-ext`, `vietnamese`, `display: 'swap'`, `preload: false`, `variable: '--font-doodle'`. The font family is `var(--font-doodle), var(--md-sys-typescale-font-plain)`, so Chinese, Japanese and Korean fall to the site's font. Only this folder imports it.
- Catalog: the three poses still and talking, a box of each tone, one with each tail, both buttons, a Vietnamese and a Japanese text.

- [x] **Step 6: Check**

Run: `npm run lint`, `npm run typecheck`, `npm test`. Expected: PASS, with `components/mascot/index.ts` in `LIGHT`.
Look at `/dev/ui` beside the mockup, light and dark, and with reduced motion: same character, no box with a visible gap.

- [x] **Step 7: Commit** — `feat(ui): the mascot and its hand-drawn boxes`

---

### Task 3: What the browser remembers, and how to address people

**Files:**
- Create: `src/lib/mascot/memory.ts`, `use-mascot-memory.ts`, `address.ts`, `use-address.ts`
- Modify: `src/lib/workspace/storage.ts`, `messages/*/common.json`
- Test: `src/lib/mascot/__tests__/memory.test.ts`, `address.test.ts`, `src/lib/workspace/__tests__/mascot-cleanup.test.ts`

**Interfaces:**
- Produces:

```ts
// memory.ts
type Address = 'brother' | 'sister' | 'anyone';
interface MascotMemory { hasMet: boolean; address: Address | null; isHidden: boolean }
const NEW_HERE: MascotMemory; // { hasMet: false, address: null, isHidden: false }
function createMascotMemory(storage: () => Pick<Storage, 'getItem' | 'setItem'>): {
  getSnapshot(): MascotMemory; update(patch: Partial<MascotMemory>): void; forget(): void; subscribe(listener: () => void): () => void };
// use-mascot-memory.ts
const mascotMemory; function useMascotMemory(): MascotMemory; // NEW_HERE on the server
// address.ts
function asksAddress(locale: AppLocale): boolean;             // vi, zh-CN, zh-TW
function addressForms(word: string): { you: string; You: string };
// use-address.ts
function useAddress(): { you: string; You: string };          // the remembered answer, else 'anyone'
// lib/workspace/storage.ts
const MASCOT_KEY = 'ezcv_mascot_v1';
```

- Messages `common.mascot.address.{brother,sister,anyone}`: vi đại ca / đại tỉ / đại hiệp; zh-CN 大哥 / 大姐 / 大侠; zh-TW 大哥 / 大姐 / 大俠; en boss, ja 親分, ko 대장님 three times each.

- [x] **Step 1: Write the failing tests**

```ts
test('it remembers across pages, and tells who listens', () => {
  const storage = memoryStorage();
  const first = createMascotMemory(() => storage);
  let told = 0;
  first.subscribe(() => told++);
  first.update({ address: 'sister' });
  first.update({ hasMet: true });
  assert.equal(told, 2);
  assert.deepEqual(createMascotMemory(() => storage).getSnapshot(), { hasMet: true, address: 'sister', isHidden: false });
});
test('damaged or foreign values count as nothing', () => {
  for (const raw of ['', '{', 'null', '[]', '{"hasMet":"yes","address":"uncle","isHidden":1}']) {
    const storage = memoryStorage();
    storage.setItem(MASCOT_KEY, raw);
    assert.deepEqual(createMascotMemory(() => storage).getSnapshot(), NEW_HERE, raw);
  }
});
test('blocked storage: it still works until the page is left', () => {
  const memory = createMascotMemory(() => { throw new Error('blocked'); });
  memory.update({ hasMet: true });
  assert.equal(memory.getSnapshot().hasMet, true);
});
test('the snapshot is the same object until something changes', () => {
  const memory = createMascotMemory(memoryStorage);
  assert.equal(memory.getSnapshot(), memory.getSnapshot());
});
test('who is asked, and capitals', () => {
  assert.deepEqual(SUPPORTED_LOCALES.filter(asksAddress).sort(), ['vi', 'zh-CN', 'zh-TW']);
  assert.deepEqual(addressForms('đại ca'), { you: 'đại ca', You: 'Đại ca' });
  assert.deepEqual(addressForms('親分'), { you: '親分', You: '親分' });
});
```

`mascot-cleanup.test.ts`, with `stubBrowser`: `clearAllWorkspaceClientData()` and `clearGuestWorkspaceClientData()` remove `MASCOT_KEY` from both storages. With `{ isElsewhere: true }` the value in `localStorage` stays (the other tab removed the old one; this is the next person's) and the one in `sessionStorage` goes. `clearWorkspaceFor('expired')` keeps it. `setSharedPcMode(true)` moves it from `localStorage` to `sessionStorage`; `false` moves it back.

- [x] **Step 2: Run and see them fail**

Run: `node --experimental-strip-types --test "src/lib/mascot/__tests__/*.test.ts" "src/lib/workspace/__tests__/mascot-cleanup.test.ts"`
Expected: FAIL.

- [x] **Step 3: Implement**

The removal is in `storage.ts` itself, not in a cleanup hook: someone can sign out on a page that never loaded the mascot. `use-mascot-memory.ts` also registers a cleanup hook that calls `forget()`, which drops the copy in memory and reads the storage again. The storage is `isSharedPcMode() ? sessionStorage : localStorage`, looked up at each access.

- [x] **Step 4: Run again**, plus `npm run lint`, `npm run typecheck`, `npm test`. Expected: PASS. If `message-keys` reports the address words as unread, the consumer is `use-address.ts`: its key must be typed `address.${Address}`.

- [x] **Step 5: Commit** — `feat(mascot): it remembers whom it has met, until they sign out`

---

### Task 4: The donation board

**Files:**
- Create: `src/features/ai-credits/components/donation-board.tsx`, `donation-board.module.css`
- Modify: `src/contracts/billing.contract.ts`, `src/features/ai-credits/lib/shop.ts`, `components/pack-list.tsx`, `components/credits-view.tsx`, `lib/__tests__/samples-shop.ts` (`donation: null`), `messages/*/billing.json`, `react-aria-boundary.test.ts` (`LIGHT`)
- Test: `src/features/ai-credits/lib/__tests__/shop.test.ts`, the test of the billing contract (create `src/contracts/__tests__/billing.contract.test.ts` if there is none)

**Interfaces:**
- Consumes: `Mascot`, `DoodleBox`, `DoodleButton`, `doodleFont` (Task 2); `useAddress` (Task 3); `useCopy`, `withoutSpaces` (existing).
- Produces: `type Donation = { bank: string; account: string; holder: string; qrUrl: string }`; `Shop.donation: Donation | null`; `function donationToShow(shop: Shop): Donation | null` in `shop.ts`; `<DonationBoard donation={Donation} />`.

- [x] **Step 1: Write the failing tests**

```ts
const donation = { bank: 'MBBank', account: '0123456789', holder: 'NGUYEN VAN A', qrUrl: 'https://vietqr.app/img?acc=1' };

test('the board is there only while nothing can be bought and nobody knows until when', () => {
  const shown = (patch: Partial<Shop>) => donationToShow(shop({ donation, ...patch })) !== null;
  assert.equal(shown({ selling: false }), true);                                       // soon
  assert.equal(shown({ configured: false, selling: false }), true);                    // off
  assert.equal(shown({ selling: false, resumesAt: '2026-12-31T17:00:00Z' }), false);   // paused
  assert.equal(shown({ unlimited: true, selling: false }), false);
  assert.equal(shown({}), false);                                                      // open
  assert.equal(donationToShow(shop({ selling: false })), null);                        // no account
});
// contract
test('a server without donations is understood', () => {
  const { donation: _, ...old } = shop();
  assert.equal(ShopSchema.parse(old).donation, null);
  assert.equal(ShopSchema.parse({ ...old, donation: null }).donation, null);
  assert.deepEqual(ShopSchema.parse({ ...old, donation }).donation, donation);
});
```

- [x] **Step 2: Run and see them fail**

Run: `node --experimental-strip-types --test "src/features/ai-credits/lib/__tests__/shop.test.ts" "src/contracts/__tests__/billing.contract.test.ts"`
Expected: FAIL.

- [x] **Step 3: Contract and rule.** `donation` is `nullish` and becomes `null` when missing. `donationToShow` uses `shopMode`.

- [x] **Step 4: Texts**, `billing.donate`: `heading` "Chủ quán nghèo quá, chưa có tiền mua domain!", `text` "Không có domain nên chưa có chức năng thanh toán, gói AI vì vậy chưa mua được. {You} thương tình thì bố thí ly trà đá, tiểu đệ đội ơn.", `cardTitle` "Ủng hộ EzCV", `account` "Số tài khoản", `scan` "Quét bằng app ngân hàng", `qrAlt` "Mã QR để chuyển tiền ủng hộ vào tài khoản {account}, {bank}", `abroad` (shown when the language is not vi) "Đây là tài khoản ngân hàng ở Việt Nam." The copy button and its messages are the existing `billing.order.{copy,copied,copiedValue,copyFailed}`. There is no sentence about credits not being given.

- [x] **Step 5: The board**

The sad mascot hangs over the top edge of a `board` box. Inside: heading (`h3`), text, a white box with "bank · holder", the account number in the site's own bold font and **Chép** (copies `withoutSpaces(account)`, says so in a `role="status"`), the line for abroad, and the QR in a white box: `<img>` 180px, never below 160px, `referrerPolicy="no-referrer"`, `onError` removes the whole frame. In the DOM and on a phone the account comes before the QR; from 560px of its own width (container query) they are side by side. The QR is drawn as it comes, without filter or rounding.

`pack-list.tsx`: in `off` and `soon`, when `donationToShow(shop)` gives an account, the board takes the place of the `Notice`; the pack list below stays in `soon`. `credits-view.tsx`: with `overview.configured === false` show the card titled `billing.donate.cardTitle` with the board alone, if there is an account; else nothing, as today. Load the board with `next/dynamic` so that other visitors of `/pricing` do not load the drawing; add `features/ai-credits/components/donation-board.tsx` to `LIGHT`.

- [x] **Step 6: Check**

Run: `npm run lint`, `npm run typecheck`, `npm test`. Expected: PASS.
Look at `/pricing` with a stub of `/billing/packs` for `soon`, `off`, `paused`, `open`, and `soon` without an account, at 360 and 1280px, light and dark, vi and ja; once with a `qrUrl` that fails. Measure `/pricing` again with the script of Task 2.

- [x] **Step 7: Commit** — `feat(credits): a board to support the site while nothing is for sale` (both sizes in the body)

---

### Task 5: The rules of the guide, and every tip

**Files:**
- Create: `src/features/cv-workbench/lib/guide-flow.ts`, `guide-tips.ts`
- Modify: `src/features/cv-workbench/lib/editor-selection.ts`, `components/editor/editor-panel.tsx` (uses `editorView`), `messages/*/workbench.json`, `src/i18n/__tests__/message-keys.test.ts`
- Test: `lib/__tests__/guide-flow.test.ts`, `guide-tips.test.ts`, `guide-samples.test.ts`

**Interfaces:**
- Produces:

```ts
// editor-selection.ts, moved out of editor-panel.tsx
type EditorView = 'overview' | 'basics' | Exclude<ListSectionId, 'profiles'>;
function editorView(selection: EditorSelection | null): EditorView;

// guide-flow.ts
type TourStop = 'sections' | 'templates' | 'check' | 'pdf';
const TOUR: readonly TourStop[];
type GuideState =
  | { kind: 'idle' }
  | { kind: 'greeting'; step: 'address' | 'invite' }
  | { kind: 'tour'; stops: readonly TourStop[]; stop: TourStop }
  | { kind: 'tip' };
type GuideEvent =
  | { type: 'greet'; asksAddress: boolean }  // the CV has opened and canGreet said yes
  | { type: 'addressed' }
  | { type: 'startTour' } | { type: 'next' } | { type: 'stopsSeen'; stops: readonly TourStop[] }
  | { type: 'toggle' }                       // the character was pressed
  | { type: 'close' }                        // declined, dismissed, Esc, tour stopped
  | { type: 'typed' }                        // something was typed on the page
  | { type: 'away' };                        // AI mode, full preview, conflict, trash
function guideReducer(state: GuideState, event: GuideEvent): GuideState;
function endsGreeting(state: GuideState, event: GuideEvent): boolean; // then hasMet is stored
function canGreet(input: { memory: MascotMemory; mode: BuilderViewMode; isTrashed: boolean; hasConflict: boolean }): boolean;
function isEscapeForGuide(event: Pick<KeyboardEvent, 'key' | 'defaultPrevented' | 'isComposing'>): boolean;

// guide-tips.ts
type SectionTip = Exclude<EditorView, 'overview'>;
type ModeTip = 'templates' | 'design' | 'check';
type TipId = 'overview' | SectionTip | ModeTip;
function tipFor(mode: ToolMode, selection: EditorSelection | null): TipId | null; // null in AI mode
function hasThirdRule(id: SectionTip): id is 'experience' | 'projects';
function industryForTip(industry: IndustryPresetId | undefined): IndustryPresetId | null;
```

- Messages `workbench.guide.tips.<SectionTip>.{joke,rule1,rule2,dont,do}`, `rule3` for `experience` and `projects`; `workbench.guide.tips.<ModeTip>.{joke,text}`.

- [x] **Step 1: Write the failing tests**

```ts
const idle = { kind: 'idle' } as const;
const run = (state: GuideState, ...events: GuideEvent[]) => events.reduce(guideReducer, state);

test('the greeting asks once how to address people, then invites', () => {
  assert.deepEqual(run(idle, { type: 'greet', asksAddress: true }), { kind: 'greeting', step: 'address' });
  assert.deepEqual(run(idle, { type: 'greet', asksAddress: true }, { type: 'addressed' }), { kind: 'greeting', step: 'invite' });
  assert.deepEqual(run(idle, { type: 'greet', asksAddress: false }), { kind: 'greeting', step: 'invite' });
});
test('what makes the greeting the last one', () => {
  const greeting = { kind: 'greeting', step: 'invite' } as const;
  for (const type of ['startTour', 'close', 'typed', 'toggle'] as const) {
    assert.equal(endsGreeting(greeting, { type }), true, type);
    assert.equal(endsGreeting(idle, { type }), false, type);
  }
  assert.equal(endsGreeting(greeting, { type: 'away' }), false);
  assert.deepEqual(run(greeting, { type: 'away' }), idle);
  assert.deepEqual(run(greeting, { type: 'typed' }), idle);
});
test('typing closes the greeting, but not a tip somebody asked for', () => {
  assert.deepEqual(run({ kind: 'tip' }, { type: 'typed' }), { kind: 'tip' });
});
test('a press opens the tip and closes it again', () => {
  assert.deepEqual(run(idle, { type: 'toggle' }), { kind: 'tip' });
  assert.deepEqual(run(idle, { type: 'toggle' }, { type: 'toggle' }), idle);
});
test('four stops, then the tour is over, and one press too many does nothing', () => {
  let state = run(idle, { type: 'startTour' });
  const seen: string[] = [];
  while (state.kind === 'tour') { seen.push(state.stop); state = run(state, { type: 'next' }); }
  assert.deepEqual(seen, ['sections', 'templates', 'check', 'pdf']);
  assert.deepEqual(run(state, { type: 'next' }), idle);
});
test('a stop that is not on the screen is left out and not counted', () => {
  const start = run(idle, { type: 'startTour' }, { type: 'stopsSeen', stops: ['templates', 'pdf'] });
  assert.deepEqual(start, { kind: 'tour', stops: ['templates', 'pdf'], stop: 'templates' });
  const atCheck = { kind: 'tour', stops: TOUR, stop: 'check' } as const;
  assert.deepEqual(run(atCheck, { type: 'stopsSeen', stops: ['sections', 'templates', 'pdf'] }),
    { kind: 'tour', stops: ['sections', 'templates', 'pdf'], stop: 'pdf' });
  assert.deepEqual(run(atCheck, { type: 'stopsSeen', stops: ['sections'] }), idle);
  assert.deepEqual(run(atCheck, { type: 'stopsSeen', stops: [] }), idle);
});
test('when there is no greeting', () => {
  const input = { memory: NEW_HERE, mode: 'split', isTrashed: false, hasConflict: false } as const;
  assert.equal(canGreet(input), true);
  assert.equal(canGreet({ ...input, mode: 'templates' }), true);
  for (const patch of [{ mode: 'ai' }, { mode: 'preview' }, { isTrashed: true }, { hasConflict: true },
    { memory: { ...NEW_HERE, hasMet: true } }, { memory: { ...NEW_HERE, isHidden: true } }] as const) {
    assert.equal(canGreet({ ...input, ...patch }), false, JSON.stringify(patch));
  }
});
test('Esc that belongs to something else is left alone', () => {
  const key = { key: 'Escape', defaultPrevented: false, isComposing: false };
  assert.equal(isEscapeForGuide(key), true);
  assert.equal(isEscapeForGuide({ ...key, defaultPrevented: true }), false);
  assert.equal(isEscapeForGuide({ ...key, isComposing: true }), false);
  assert.equal(isEscapeForGuide({ ...key, key: 'a' }), false);
});
test('the tip follows what is open', () => {
  assert.equal(tipFor('split', null), 'overview');
  assert.equal(tipFor('split', { kind: 'header' }), 'basics');
  assert.equal(tipFor('split', { kind: 'section', sectionId: 'profiles' }), 'basics');
  assert.equal(tipFor('split', { kind: 'item', sectionId: 'experience', itemId: 'e1' }), 'experience');
  assert.equal(tipFor('templates', { kind: 'header' }), 'templates');
  assert.equal(tipFor('design', null), 'design');
  assert.equal(tipFor('ats', null), 'check');
  assert.equal(tipFor('ai', null), null);
});
test('the tip of the industry only when one was chosen', () => {
  assert.equal(industryForTip(undefined), null);
  assert.equal(industryForTip('general'), null);
  assert.notEqual(industryForTip(INDUSTRY_PRESET_IDS.find((id) => id !== 'general')), null);
});
```

`guide-samples.test.ts`, for each of the six locales, reading the JSON: `lintText(sample, field)` is `[]` for `basics.do` → `summary`, `experience.do` and `volunteer.do` → `bullet`, `projects.do` → `projectDescription`, `education.do` → `educationBullet`; `isGoodLength(countWords(basics.do))` is true; no `do`, `dont` or rule holds `[`.

- [x] **Step 2: Run and see them fail**

Run: `node --experimental-strip-types --test "src/features/cv-workbench/lib/__tests__/guide-*.test.ts"`
Expected: FAIL.

- [x] **Step 3: Implement the two files and `editorView`.** `stopsSeen` keeps the current stop when it is still there, else goes to the next one in `TOUR` order that is, else ends the tour. `next` after the last stop ends it. `away` always gives `idle`.

- [x] **Step 4: The tips in six languages.** Vietnamese from the table in the spec, one rule per "·", with `(mẹo theo ngành…)` left to Task 6. The three mode tips are the spec's two sentences: the first as `joke`, the second as `text`. In the other languages use tools, certificates and exams people know there (JLPT, TOPIK, IELTS and so on), and keep the rules saying the same as `WRITING_RULES`. Nothing reads these messages before Task 6, so add `/^workbench\.guide\./` to `BY_HAND` in `src/i18n/__tests__/message-keys.test.ts` here; Task 6 removes it.

- [x] **Step 5: Run again**, plus `npm run lint`, `npm run typecheck`, `npm test`. Expected: PASS.

- [x] **Step 6: Commit** — `feat(cv-builder): what to write in each section, in six languages`

---

### Task 6: The mascot stands in the builder

**Files:**
- Create: `hooks/use-guide.ts`, `components/guide/{mascot-guide,guide-greeting,guide-tip,guide-surface}.tsx`, `components/guide/guide.module.css` (all in `features/cv-workbench/`)
- Modify: `src/components/editor-shell/{editor-shell,split-pane}.tsx` and their CSS, `components/workbench-shell.tsx`, `components/editor/editor-panel.tsx`, `components/builder-more-menu.tsx`, `messages/*/workbench.json`, `src/i18n/__tests__/message-keys.test.ts`, `frontend/AGENTS.md`

**Interfaces:**
- Consumes: Tasks 2, 3 and 5.
- Produces: `EditorShellProps.panelCorner?: ReactNode`; `interface Guide { state: GuideState; isVisible: boolean; send(event: GuideEvent): void }`; `function useGuide(builder: UseCvBuilderReturn, mode: ToolMode): Guide`; `<MascotGuide guide={Guide} builder={UseCvBuilderReturn} mode={ToolMode} />`; `<GuideSurface label={string} isGreeting? onClose children />`, which Task 7 does not use.

- [x] **Step 1: The corner of the panel**

`SplitPane` puts the scrolling `.panel` and the `panelCorner` in a new positioned `.side`, which takes over the panel's flex basis, `min-width: 320px`, and what `.previewOnly` and the 899px query hide. `.panel` stays the direct parent of the editor's content, because `editor-panel.tsx` scrolls its parent. The corner is absolute: right and bottom from 900px, left 16px and bottom 16px below. With a corner, `--editor-panel-end-space` is 108px from 900px (88px stays below), and the panel's bottom padding uses it there too. The corner joins `.fab` in the rule of `editor-shell.module.css` that hides it while typing below 900px. Without `panelCorner` (cover letters) nothing changes.

- [x] **Step 2: `useGuide`**, called in `OpenBuilder` so that changing the mode keeps its state.

When `builder.isOpen` first becomes true it asks `canGreet` once and sends `greet` with `asksAddress(locale) && memory.address === null`; if the answer is no, the greeting waits for the next opening. It sends `away` when the mode is AI, the preview is full, or a conflict or the trash banner appears; `typed` on any `input` event of the page while greeting. `send` stores `hasMet` when `endsGreeting` says so. `startTour` also calls `setViewMode('split')` and `setSelection(null)`. `isVisible` is false when hidden, in AI mode and in the full preview.

- [x] **Step 3: The texts**, `workbench.guide`:

| Key | vi |
|---|---|
| `ask` (name of the character's button) | Hỏi tiểu đệ |
| `greeting.hello` / `greeting.howToAddress` / `greeting.anyone` | Tiểu đệ xin ra mắt! / Xưng hô sao cho phải phép đây? / Gì cũng được |
| `greeting.invite` / `greeting.start` / `greeting.skip` | Để tiểu đệ dẫn {you} đi tuần một vòng địa bàn, 4 chỗ thôi. / Đi một vòng / Để ta tự xem |
| `dontLabel` / `doLabel` / `close` | Đừng viết / Nên viết / Tiểu đệ lui đi |
| `overview.title` / `overview.text` | {You} cần gì nào? / Mở một mục rồi gõ đầu tiểu đệ là có gợi ý cho mục đó. |
| `overview.again` / `overview.hide` / `recall` | Đi lại một vòng / Cho tiểu đệ nghỉ phép / Gọi tiểu đệ |
| `overview.hidden` (snackbar after hiding) | Tiểu đệ nghỉ phép đây. Cần thì mở menu ⋯ gọi một tiếng. |
| `overview.more` | Web còn mấy món nữa |
| `overview.ai` / `overview.design` | Trợ lý AI: nhờ viết lại hoặc góp ý. / Thiết kế: màu, phông, lề. |
| `overview.letters` / `overview.tracker` / `overview.documents` | Thư xin việc / Theo dõi ứng tuyển / Nhập CV có sẵn (PDF, Word) và chia sẻ bằng link: ở trang Tài liệu |

The two buttons for đại ca and đại tỉ show the address words with a capital. The last three of the list are links to the routes the workspace navigation uses for those pages.

- [x] **Step 4: Components**

- `mascot-guide.tsx`: the character is a native button named `ask`, `aria-expanded`; it sends `toggle`. During the tour the corner is empty. Closing gives the focus back to it; hiding gives it to `#toolbar-more-btn`.
- `guide-surface.tsx`: from 900px a paper box right of the character with a left tail, over the preview, anchored to the bottom, at most 340px wide and no higher than the stage less 16px (it scrolls inside); the character then points. Below 900px the greeting is a box above the character with a bottom tail, and a tip is a doodle sheet from the bottom, a React Aria `ModalOverlay`/`Modal`/`Dialog`, with the waving character on top. It is a `dialog` with `label`, not modal from 900px. A tip takes the focus when it opens; **the greeting does not**, and is announced with `role="status"`. Esc: a listener on `window` (React Aria handles its own on the way there) that asks `isEscapeForGuide`. A tip stays open when the page is pressed, and its content follows `tipFor`.
- `guide-tip.tsx`: section tip (joke as heading, rules as a list, the two example boxes in `dont` and `do`, each with its label in words and a drawn cross or tick), mode tip, or overview. For `basics`, `getIndustryCopy(industryForTip(…), locale).atsTipBody` is a third rule when there is one.
- `editor-panel.tsx`: remove the `RichTooltip`, its imports, and `workbench.basics.atsTipTitle` in all six locales. `builder-more-menu.tsx`: "Gọi tiểu đệ" before `import`, only while hidden; it stores `isHidden: false`.

- [x] **Step 5: Check**

Run: `npm run lint`, `npm run typecheck`, `npm test`. Expected: PASS, with no `workbench.guide` line in `BY_HAND`.
In the browser, as a guest without a backend (`BACKEND_ORIGIN=http://127.0.0.1:9`), at 1280 and 360px:
1. First opening: the greeting is there, the focus is not in it, a click into the name field and one letter close it, and a reload does not bring it back.
2. Clear the storage, open with `?` AI mode, go to "Soạn": no greeting until the next opening.
3. Open the tip in Kinh nghiệm, go to Học vấn: the text changes. Open ⋯ and press Esc: only the menu closes; press it again: the tip closes and the focus is on the character.
4. The last row and its menu button can be scrolled clear of the character. At 360px it disappears while typing.
5. Hide it, call it back from ⋯. Sign out or clear the guest: it greets again.

- [x] **Step 6: Commit** — `feat(cv-builder): the mascot greets and gives tips`. `frontend/AGENTS.md` gets one line each about `panelCorner`, `components/mascot` in the list of light components, and `MASCOT_KEY`.

---

### Task 7: The tour

**Files:**
- Create: `features/cv-workbench/lib/tour-geometry.ts`, `hooks/use-tour-target.ts`, `components/guide/guide-tour.tsx`, `guide-tour.module.css`
- Modify: `components/navigation-rail/navigation-item.tsx` (`data-navigation-id={item.id}` on link and button), `components/editor/editor-section-list.tsx` (`data-tour="sections"` on the outer `div`), `components/export-menu.tsx` (`data-tour="pdf"` on both spans), `components/guide/mascot-guide.tsx`, `messages/*/workbench.json`
- Test: `lib/__tests__/tour-geometry.test.ts`

**Interfaces:**
- Consumes: `Guide`, `TourStop`, `isEscapeForGuide`, `ringOutline`, `useDismiss`.
- Produces:

```ts
interface Box { left: number; top: number; width: number; height: number }
interface Size { width: number; height: number }
const STOP_SELECTORS: Record<TourStop, string>;
function firstOnScreen(boxes: Box[], screen: Size): Box | null;   // skips hidden (0×0) and off-screen ones
function ringAround(target: Box, screen: Size): Box;              // 8px around it, cut 4px from the screen's edge
function placeBubble(ring: Box, bubble: Size, screen: Size): { left: number; top: number };
function useTourTarget(stop: TourStop): Box | null;
```

- [x] **Step 1: Write the failing tests**

```ts
const desktop = { width: 1280, height: 800 };
const phone = { width: 360, height: 640 };
const hidden = { left: 0, top: 0, width: 0, height: 0 };
const rail = { left: 12, top: 180, width: 72, height: 56 };
const bar = { left: 80, top: 580, width: 64, height: 56 };

test('of two buttons for one place, the one that is shown', () => {
  assert.deepEqual(firstOnScreen([rail, hidden], desktop), rail);
  assert.deepEqual(firstOnScreen([hidden, bar], phone), bar);
  assert.equal(firstOnScreen([hidden, hidden], phone), null);
  assert.equal(firstOnScreen([{ ...bar, top: 900 }], phone), null);
  assert.equal(firstOnScreen([], phone), null);
});
test('the ring stays on the screen around something larger than it', () => {
  const ring = ringAround({ left: 14, top: 72, width: 332, height: 900 }, phone);
  assert.ok(ring.left >= 4 && ring.top >= 4);
  assert.ok(ring.left + ring.width <= 356 && ring.top + ring.height <= 636);
});
test('the bubble is on the screen and, where there is room, not on the ring', () => {
  const bubble = { width: 320, height: 190 };
  const isInside = (at: { left: number; top: number }, screen: Size) =>
    at.left >= 8 && at.top >= 8 && at.left + bubble.width <= screen.width - 8 && at.top + bubble.height <= screen.height - 8;
  const overlaps = (at: { left: number; top: number }, ring: Box) =>
    at.left < ring.left + ring.width && at.left + bubble.width > ring.left && at.top < ring.top + ring.height && at.top + bubble.height > ring.top;
  const pdf = { left: 1090, top: 12, width: 150, height: 48 };
  for (const [target, screen] of [[rail, desktop], [pdf, desktop], [bar, phone]] as const) {
    const ring = ringAround(target, screen);
    const at = placeBubble(ring, bubble, screen);
    assert.ok(isInside(at, screen));
    assert.ok(!overlaps(at, ring));
  }
  const list = ringAround({ left: 14, top: 72, width: 332, height: 900 }, phone);
  assert.ok(isInside(placeBubble(list, bubble, phone), phone));
});
```

- [x] **Step 2: Run and see them fail**

Run: `node --experimental-strip-types --test "src/features/cv-workbench/lib/__tests__/tour-geometry.test.ts"`
Expected: FAIL.

- [x] **Step 3: The geometry.** `placeBubble` tries right, below, above, left with a 12px gap, moved along the ring to stay 8px inside the screen; when no side has room it sits at the bottom of the screen, over the ring. Selectors: `[data-tour="sections"]`, `[data-navigation-id="templates"]`, `[data-navigation-id="ats"]`, `[data-tour="pdf"]`.

- [x] **Step 4: Texts**, `workbench.guide.tour`: `<stop>.{title,text}` from the spec's table, `progress` "{step}/{total}", `next` "Đi tiếp", `stop` "Thôi khỏi", `done` "Rõ rồi!" (the last stop has only this button).

- [x] **Step 5: The component**

`useTourTarget` measures in `requestAnimationFrame` while the tour runs and sets state only when the box changed, so scrolling, resizing, the splitter and a banner are all followed. `guide-tour.tsx` is rendered in a portal in `document.body`, `position: fixed`, below `--md-sys-z-index-modal`. It reports the stops that `firstOnScreen` finds with `stopsSeen`, first after the section list is on the screen and then whenever that set changes. The ring is `ringOutline` in `horn`, 4px, with a paper edge, `pointer-events: none`. The bubble is a `dialog` named by its title, with the waving character beside it from 900px and none on phones; its title gets the focus at each stop. `useDismiss` on the bubble and Esc send `close`; the focus then goes to the character. Ring and bubble glide between stops, except with reduced motion.

- [x] **Step 6: Check**

Run: `npm run lint`, `npm run typecheck`, `npm test`. Expected: PASS.
In the browser: the whole tour with the keyboard only, at 1280 and 360px; at stop 2 drag the window across 900px (the ring moves to the other bar); scroll the section list at stop 1; press the page (ends); start it from the templates mode (goes to the sections first, and the CV, its save state and undo have not changed).

- [x] **Step 7: Commit** — `feat(cv-builder): a tour of four places`

---

### Task 8: The whole thing, looked at

**Files:**
- Modify: whatever the checks turn up; `docs/superpowers/plans/2026-12-26-mascot-guide.md` (ticks)

- [x] **Step 1: Everything automated**

Run in `frontend/`: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. Run in `backend/`: `go vet ./...`, `go vet -tags=integration ./...`, `go test ./...`, `go build ./cmd/ezcv`; `go test -tags=integration ./...` if its database is available, otherwise say that it was not run. Expected: PASS.

- [x] **Step 2: Look at it**

Screenshots at 360, 768, 900 and 1280px, light and dark, of: greeting, tip of Kinh nghiệm, overview, each tour stop, board in `soon` and `off`. In all six languages at 360 and 1280px: no clipped text, no missing characters, `{you}` replaced everywhere. Once with `forced-colors`, once with reduced motion.

- [x] **Step 3: Size of `/pricing`**: the script of Task 2, without a board and with one, next to the number from before.

- [x] **Step 4: Report** to the owner, with the numbers, and what only they can do: set the three `DONATE_*` values on the server, scan the QR with a real banking app, have native readers look at zh-CN, zh-TW, ja and ko. Commit fixes as `fix(mascot): …`.
