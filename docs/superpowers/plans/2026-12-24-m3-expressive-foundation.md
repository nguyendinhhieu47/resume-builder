# Material 3 Expressive Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give EzCV a Material 3 Expressive design system (tokens, component library, catalog page) and re-theme every existing screen with it, without changing any screen's layout.

**Architecture:** CSS custom properties in three layers (generated reference/colour tokens → system tokens → component tokens). A legacy bridge file redefines today's token names in terms of the new roles, so existing CSS re-themes at once. New components live one per folder in `src/components/`, wrap React Aria Components for behaviour, and are styled only with CSS Modules.

**Tech Stack:** Next.js 16.4.6, React 19.3, CSS Modules, `react-aria-components` 1.23.0, `@material/material-color-utilities` 0.3.0 (dev only), lucide-react, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-24-m3-expressive-foundation-design.md` (visual references in `docs/superpowers/specs/assets/`)

## Global Constraints

- All paths below are relative to `frontend/` unless they start with `docs/`. Run npm commands in `frontend/`.
- No Tailwind, no CSS-in-JS. CSS Modules + global CSS in `src/styles/`.
- `src/components/` and `src/lib/` never import from `src/features/` or `src/app/` (`eslint-plugin-boundaries`).
- No relayout of any screen. Do not swap features' own buttons, inputs or dialogs for the new components; only re-token them.
- Never touch: `src/lib/pdf-engine/`, the 32+ CV templates' data (`templates.ts`, `templates-photo.ts`), CV accent swatches in `design-panel.tsx`, the PDF-matched `@font-face` rules for `EzcvSerif`/`EzcvSans`/`EzcvMono` in `globals.css`, and the ink variables in `pdf-page-overlay.module.css` / `pdf-inline-field-editor.tsx` (they match the paper, not the UI).
- `tokens.generated.css` is only ever written by the generator. To change a colour, change a seed or role table and regenerate.
- Colour carries meaning on status surfaces, always with a label or icon next to it. `error` red only for real failures or invalid/destructive actions; never for a low score or a rejection.
- Every text/background pair meets WCAG AA (4.5:1 body text, 3:1 large text and UI parts) in both themes.
- Light is the default theme. `data-theme` on `<html>` and `useTheme()` stay the mechanism. A stored `localStorage.theme` choice is kept.
- UI strings in shipped components come from props (no hard-coded English in `src/components/`). New components that render an icon-only control take a required label prop. The catalog page may hard-code text.
- Six locales: vi, en, zh-CN, zh-TW, ja, ko. Components must not clip long Vietnamese text or CJK glyphs (no fixed heights on text containers that can wrap; diacritics need line-height ≥ 1.2 on headings).
- Everything that moves respects `prefers-reduced-motion`.
- Icons stay lucide-react.
- Before each commit: `npm run lint`, `npm run typecheck`, `npm test` pass with no new warnings.
- End commit messages with the line `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. A Vietnamese user's React Aria widgets render on the server in one locale and hydrate in another (Vietnamese is not among React Aria's bundled languages) → no hydration warning, no crash, English fallback for its internal strings. (Task 5)
2. `localStorage` is blocked or holds junk (`theme = "blue"`) → page loads in light, no exception. (Task 2)
3. A score exactly on a band edge or absent (85, 84, 65, 64, 0, `null`) → the right role; `null` is "not scored", 0 is a real low score. (Task 3)
4. A CSS variable is used but defined nowhere (about 25 today, e.g. `--p-status-pass`, `--bg-elevated`), so a colour silently disappears → a test fails naming the variable. (Task 2, Task 4)
5. A button is submitted twice while loading, or a very long Vietnamese label sits in a button/chip on a 360px phone → the second press is ignored; the text wraps or ellipsizes without overflowing its container. (Task 5)

---

### Task 1: Colour token generator

**Files:**
- Create: `scripts/design-tokens/palette.mjs` (pure: seeds, role table, CSS rendering)
- Create: `scripts/generate-tokens.mjs` (writes the file)
- Create: `src/styles/tokens.generated.css` (generator output, committed)
- Create: `src/styles/__tests__/tokens-generated.test.ts`
- Modify: `package.json` (dev dependency `@material/material-color-utilities` pinned exactly `0.3.0`; script `"tokens": "node scripts/generate-tokens.mjs"`)

**Interfaces:**
- Produces, from `palette.mjs`: `SEEDS`, `ROLES`, `CONTRAST_PAIRS`, `buildTokens(seeds = SEEDS): { ref: Record<string,string>, light: Record<string,string>, dark: Record<string,string> }` (keys without the `--` prefix, values lower-case hex), `renderCss(tokens): string`.
- Produces CSS variables: `--md-ref-palette-<palette><tone>`, `--md-sys-color-<role>`.

0.3.0 is pinned because 0.4.0's ESM build has extensionless relative imports that plain Node cannot resolve. Say so in a comment.

**Seeds** (each builds `TonalPalette.fromHueAndChroma(hct.hue, chroma)`; `chroma: null` means keep the seed's own):

| palette | seed | chroma |
|---|---|---|
| primary | `#3D5AFE` | null |
| secondary | `#3D5AFE` | 24 |
| tertiary | `#7A4596` | null |
| neutral | `#3D5AFE` | 5 |
| neutral-variant | `#3D5AFE` | 9 |
| error | `#BA1A1A` | null |
| success | `#4A5C00` | null |
| warning | `#7B4F00` | null |
| attention | `#C2410C` | 60 |
| progress | `#00897B` | 36 |
| closed | `#A86A75` | 14 |

Reference tones emitted per palette: 0, 4, 6, 10, 12, 17, 20, 22, 24, 30, 35, 40, 50, 60, 70, 80, 87, 90, 92, 94, 95, 96, 98, 99, 100.

**System roles** (role: palette, light tone / dark tone):

- `primary`: primary, 46 / 80 (46 is the seed's own tone, so the mockup's indigo survives; M3's default 40 would darken it) · `on-primary` 100/20 · `primary-container` 90/30 · `on-primary-container` 10/90 · `inverse-primary` 80/40
- `secondary`: 40/80 · `on-secondary` 100/20 · `secondary-container` 90/30 · `on-secondary-container` 10/90
- `tertiary`, `error`: same tones as `secondary`
- from neutral: `surface` 98/6 · `surface-dim` 87/6 · `surface-bright` 98/24 · `surface-container-lowest` 100/4 · `surface-container-low` 96/10 · `surface-container` 94/12 · `surface-container-high` 92/17 · `surface-container-highest` 90/22 · `on-surface` 10/90 · `inverse-surface` 20/90 · `inverse-on-surface` 95/20 · `scrim` 0/0 · `shadow` 0/0
- from neutral-variant: `on-surface-variant` 30/80 · `on-surface-muted` 42/65 (EzCV extension: third-level text that still passes AA) · `outline` 50/60 · `outline-variant` 80/30
- For each status `success`, `warning`, `attention`, `progress`, `closed`: `status-<s>` (strong accent) 35/80 · `on-status-<s>` 100/20 · `status-<s>-container` 90/30 · `on-status-<s>-container` 10/90. Exception: `status-attention-container` is 80/30 so it reads clearly deeper than warning's amber and than error's pink.
- Aliases, emitted as `var()` references, not hexes: `status-info*` → the `primary` set, `status-letter*` → the `tertiary` set, `status-neutral-container` → `surface-container-highest`, `on-status-neutral-container` → `on-surface-variant`, `status-neutral` → `outline`, `on-status-neutral` → `surface`. In `buildTokens` output the aliases appear resolved to hexes so tests can read them; `renderCss` writes the `var()` form.

Tones not in the reference list (46, 42, 65) are computed directly and written as hexes; every other role is written as `var(--md-ref-palette-…)`.

`renderCss` output: a "generated, do not edit, run npm run tokens" header comment, `:root { ref… }`, then `:root, [data-theme="light"] { color-scheme: light; … }`, then `[data-theme="dark"] { color-scheme: dark; … }`.

- [ ] **Step 1: Write failing tests** in `src/styles/__tests__/tokens-generated.test.ts`:
  - `generator is deterministic`: `renderCss(buildTokens()) === renderCss(buildTokens())`.
  - `committed file matches the generator`: `tokens.generated.css` read from disk (normalise `\r\n` → `\n`) equals `renderCss(buildTokens())`.
  - `brand primary keeps the seed's indigo`: light `md-sys-color-primary` is within 6 per RGB channel of `#3d5afe`.
  - `every contrast pair passes AA in both themes`: iterate `CONTRAST_PAIRS: Array<{ fg: string; bg: string; min: 3 | 4.5 }>`; compute WCAG contrast in the test from hex (own small helper, not the library); collect failures and assert the list is empty. Pairs must include: every `on-X`/`X` and `on-X-container`/`X-container` at 4.5; `on-surface`, `on-surface-variant`, `on-surface-muted` on each of `surface`, `surface-container-lowest|low|(base)|high|highest` at 4.5; `primary`, `error` and every `status-<s>` accent on `surface`, `surface-container-low` and `surface-container` at 4.5; `outline` on `surface` at 3.
  - `attention is told apart from warning and error`: in both themes the RGB distance (Euclidean) between `status-attention-container` and each of `status-warning-container` and `error-container` is ≥ 40.
- [ ] **Step 2: Run** `npm test` — expected: the new file fails (module not found), everything else passes.
- [ ] **Step 3: Implement** `palette.mjs`, `generate-tokens.mjs`, run `npm run tokens`. If a pair fails, move that role's tone by the smallest amount that passes and note it in a comment beside the role.
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npm run typecheck` — all pass.
- [ ] **Step 5: Commit** `feat(design): generate Material 3 colour tokens from seed colours`

---

### Task 2: System tokens, legacy bridge, font, light default

After this task the whole site shows the new colours, font and roundness.

**Files:**
- Rewrite: `src/styles/tokens.css` (hand-written, non-colour system tokens only)
- Create: `src/styles/legacy-bridge.css`
- Create: `src/lib/theme-bootstrap.ts`, `src/lib/__tests__/theme-bootstrap.test.ts`
- Create: `src/styles/__tests__/css-variables.test.ts`
- Modify: `src/styles/globals.css`, `src/app/layout.tsx`, `src/lib/theme.ts`
- Modify: `src/features/agent-integrations/components/*.module.css`, `src/app/(editorial)/blog/[slug]/article.module.css`, `src/styles/blog.css` (only the rules that style real code)

**Interfaces:**
- Consumes: `--md-sys-color-*` from Task 1.
- Produces, in `tokens.css` under `:root`:
  - Fonts: `--md-sys-typescale-font-plain` (`var(--font-ui)`, then the CJK/system fallbacks exactly as in today's `--p-font-display` minus `'Inter'`), `--md-sys-typescale-font-code` (`var(--font-code)`, then today's mono fallbacks), `--md-sys-typescale-roundness: "ROND" 100`.
  - Typescale: for each of `display|headline|title|body|label` × `large|medium|small`: `--md-sys-typescale-<role>-<size>-size`, `-line-height`, `-weight`, `-tracking`. Sizes/line-heights are M3's (display 57/64, 45/52, 36/44; headline 32/40, 28/36, 24/32; title 22/28, 16/24, 14/20; body 16/24, 14/20, 12/16; label 14/20, 12/16, 11/16) in rem. Expressive (emphasised) weights: display 800, headline 800, title 700, body 400, label 600. Tracking: display/headline -0.02em, others 0.
  - Shape: `--md-sys-shape-corner-none|extra-small|small|medium|large|large-increased|extra-large|extra-large-increased|extra-extra-large|full` = 0, 4, 8, 12, 16, 20, 28, 32, 48, 9999px.
  - Elevation: `--md-sys-elevation-level0…level5` as soft box-shadows built with `color-mix(in srgb, var(--md-sys-color-shadow) N%, transparent)`; dark theme uses higher N.
  - State: `--md-sys-state-hover-opacity: 8%`, `-focus-opacity: 10%`, `-pressed-opacity: 12%`, `--md-sys-state-disabled-content-opacity: 38%`, `-disabled-container-opacity: 12%`.
  - Motion: `--md-sys-motion-spring-fast-spatial`, `-default-spatial`, `-slow-spatial` (`linear()` easings with a slight overshoot; sample a damped spring at damping ratio 0.6 / 0.8 / 0.8), matching `…-duration` tokens (350ms / 500ms / 650ms), `--md-sys-motion-easing-standard: cubic-bezier(0.2, 0, 0, 1)`, `--md-sys-motion-duration-short: 150ms`, `-medium: 300ms`.
  - Focus: `--md-sys-focus-ring-color: var(--md-sys-color-secondary)`, `--md-sys-focus-ring-width: 3px`, `--md-sys-focus-ring-offset: 2px`.
- Produces, in `theme-bootstrap.ts` (no `'use client'`): `type Theme = 'light' | 'dark'`, `DEFAULT_THEME: Theme = 'light'`, `resolveTheme(saved: string | null): Theme`, `THEME_BOOTSTRAP_SCRIPT: string`. `theme.ts` re-exports `Theme` and uses both.

**Legacy bridge values** (`legacy-bridge.css`; header comment says it is deleted when parts 1–6 are done, and lists what replaces what):

| old | new |
|---|---|
| `--bg-primary` | surface |
| `--bg-secondary` | surface-container-low |
| `--bg-tertiary`, `--bg-elevated` | surface-container-high |
| `--bg-sunken` | surface-container |
| `--bg-inverse` | inverse-surface |
| `--bg-card-hover` | `color-mix(in srgb, on-surface 8%, transparent)` |
| `--text-primary` / `--text-secondary` / `--text-tertiary` / `--text-inverse` | on-surface / on-surface-variant / on-surface-muted / inverse-on-surface |
| `--border-primary`, `--border-secondary` / `--border-hover` | outline-variant / outline |
| `--signal-accent`, `--text-accent`, `--p-violet-400…700` | primary |
| `--signal-accent-dim` | `color-mix(in srgb, primary 12%, transparent)` |
| `--interactive-bg` / `--interactive-text` | primary / on-primary |
| `--interactive-hover` | `color-mix(in srgb, primary 92%, on-primary)` |
| `--interactive-bg-alt` / `--interactive-text-alt` | secondary-container / on-secondary-container |
| `--signal-glow`, `--p-signal-glow`, `--prism-glow`, `--prism-glow-soft` | transparent |
| `--border-glow` | `var(--md-sys-elevation-level1)` |
| `--focus-ring` | `0 0 0 3px color-mix(in srgb, primary 30%, transparent)` |
| `--p-status-nominal` / `--p-status-partial` | status-success / status-warning |
| `--p-font-display`, `--p-font-serif`, `--p-font-serif-vi`, **`--p-font-mono`** | font-plain (monospaced labels are a large part of why the UI reads "technical"; real code uses font-code) |
| `--p-radius-sm` / `--p-radius` / `--p-radius-lg` / `--p-radius-full` | medium (12) / large (16) / extra-large (28) / full |
| `--p-ease-out`, `--p-ease-smooth`, `--p-ease-in-out` / `--p-ease-spring` | easing-standard / spring-fast-spatial |
| `--p-dur-*`, `--p-sp-*`, `--p-fs-*`, `--p-fw-*`, `--p-lh-*`, `--p-ls-*`, `--p-max-width`, `--p-header-h`, `--p-heartbeat-h`, `--p-border-w`, `--p-crosshair-size` | same values as today |

`--p-fw-normal` (used, undefined) = 400. Raise `--p-lh-tight` to 1.2 so Vietnamese diacritics are not clipped. **`--p-status-gap` is still defined in this task** (→ error) and removed in Task 3. Drop `--p-white-bone`, `--p-warm-paper*`, `--p-mid-gray`, `--p-dim-gray`, `--p-carbon`, `--p-deep-graphite`, `--p-ink-*`, `--p-signal-orange`, `--p-signal-dim` if grep shows no use. Keep `--prism-c1…c6` → primary until Task 4 removes their uses.

- [ ] **Step 1: Write failing tests.**
  - `theme-bootstrap.test.ts`: `resolveTheme('dark') === 'dark'`; `'light'`, `null`, `'blue'`, `''` → `'light'`. Run `THEME_BOOTSTRAP_SCRIPT` through `new Function('localStorage', 'document', script)` with fakes: saved `'dark'` → sets `data-theme` to `dark`; `null` and `'blue'` → `light`; a `localStorage` whose `getItem` throws → `light` and no exception.
  - `css-variables.test.ts`: collect every `var(--name` used in `src/**/*.{css,ts,tsx}` (skip `__tests__`) and every definition (`--name:` in CSS; `['--name' as string]` or `'--name':` in ts/tsx). Allow an explicit `RUNTIME_DEFINED` list for names set by libraries or `next/font` (`--font-ui`, `--font-code`, and React Aria's such as `--trigger-width`). For this task keep a `KNOWN_UNDEFINED` list holding only the `--primitive-*`, `--color-*`, `--font-family-code`, `--glass-backdrop-blur`, `--p-status-pass`, `--p-status-review` names; assert no undefined variable outside both lists. Tasks 3 and 4 empty `KNOWN_UNDEFINED`.
- [ ] **Step 2: Run** `npm test` — the new files fail.
- [ ] **Step 3: Implement.**
  - `globals.css`: drop the Google Fonts `@import url(...)` line; import `tokens.generated.css`, `tokens.css`, `legacy-bridge.css` first. Keep the PDF `@font-face` block byte for byte. `body` uses font-plain and `font-variation-settings: var(--md-sys-typescale-roundness)`. Remove `outline: none` from the `button` reset and add one global `:focus-visible` rule from the focus tokens. `::selection` uses primary-container / on-primary-container. Headings get the display/headline weights.
  - `layout.tsx`: `Google_Sans_Flex({ subsets: ['latin','latin-ext','vietnamese'], axes: ['ROND'], display: 'swap', variable: '--font-ui' })` and `JetBrains_Mono({ …, variable: '--font-code' })`; `<html>` gets both `.variable` classes (not `.className`); script comes from `theme-bootstrap.ts`. Read `node_modules/next/dist/docs/` on fonts first.
  - `theme.ts`: use `resolveTheme` and `DEFAULT_THEME` for the client value, server snapshot and catch branch.
  - Real code (tokens/PAT values, config snippets, blog `<code>`/`<pre>`) switches from `--p-font-mono` to `--md-sys-typescale-font-code`.
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` — all pass.
- [ ] **Step 5: Commit** `feat(design): system tokens, legacy bridge, Google Sans Flex and light default`

---

### Task 3: Status roles

**Files:**
- Create: `src/lib/status-role.ts`, `src/lib/__tests__/status-role.test.ts`
- Create: `src/styles/status.css` (imported by `globals.css`)
- Modify every file that uses `--p-status-gap`, `--p-status-pass` or `--p-status-review` (list with `grep -rnE "p-status-(gap|pass|review)" src`), plus `src/features/dashboard/components/document-card.{tsx,module.css}` and `src/features/job-tracker/components/job-tracker-view.{tsx,module.css}`
- Modify: `src/styles/legacy-bridge.css` (delete `--p-status-gap`), `src/styles/__tests__/css-variables.test.ts` (drop the two `--p-status-*` names)

**Interfaces:**
- Produces in `status-role.ts`:
  - `STATUS_ROLES = ['success','warning','attention','neutral','letter','info','progress','closed'] as const`; `type StatusRole`
  - `atsScoreStatus(score: number | null | undefined): StatusRole` — ≥85 success, ≥65 warning, <65 attention, null/undefined/NaN neutral
  - `jobStageStatus(stage: JobStatus): StatusRole` — saved neutral, applied info, interviewing progress, offer success, rejected closed (`JobStatus` type from `@/contracts/job-tracker.contract`)
  - `statusAccentVar(role: StatusRole): string` — `var(--md-sys-color-status-<role>)`
- Produces in `status.css`: `[data-status='<role>'] { --status-container; --on-status-container; --status-accent; --on-status-accent }` for each role. Elements opt in by setting `data-status` and reading those four variables in their own CSS.

**Reassigning the 28 uses of `--p-status-gap`:**

| place | becomes |
|---|---|
| login form, import modal, connect-agent dialog, integrations panel, public viewer error, dashboard share error, document-card "danger" menu item, `editor.module.css` delete/invalid states | `--md-sys-color-error` |
| `ats-live-analyzer` score colours (`getScoreColor`) | `statusAccentVar(atsScoreStatus(val))` |
| `ats-live-analyzer` warning lines, critical suggestions, `.module.css:123`; `jd-matcher-form` missing keywords; `experience-form` hint; `ats-score-card` `.missing` | `--md-sys-color-status-warning` |
| `jd-matcher-form` match rate (≥80 / ≥50 / below) | success / warning / attention accents; keep its 80/50 thresholds |
| `--p-status-pass` | status-success accent |

Two more uses of the roles, both without layout change: the document card's `ATS n%` text becomes a small pill with `data-status={atsScoreStatus(doc.atsScore)}`, and its type label for cover letters uses `letter`; each Job Tracker column's title pill/count (and the table view's stage select) carries `data-status={jobStageStatus(col.id)}`.

- [ ] **Step 1: Write failing tests** in `status-role.test.ts`: `atsScoreStatus` for 100, 85 → success; 84, 65 → warning; 64, 0 → attention; `null`, `undefined`, `NaN` → neutral. `jobStageStatus` for all five stages (iterate `JobStatusSchema.options` and assert each maps to a member of `STATUS_ROLES` and that all five differ). `no source file uses --p-status-gap`: scan `src`, expect none. `status.css` defines a block for every member of `STATUS_ROLES`.
- [ ] **Step 2: Run** `npm test` — new tests fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npm run typecheck` — pass.
- [ ] **Step 5: Commit** `feat(design): shared status colours for ATS scores and job stages`

---

### Task 4: Re-theme shared CSS, remove glow and glass, replace hard-coded colours

**Files:**
- Modify: `src/styles/components.css`, `sections.css`, `blog.css`, `motion.css`
- Modify: every `*.module.css` with a literal colour (list: `grep -rnE "#[0-9a-fA-F]{3,8}\b|rgba?\(" src --include=*.module.css`), `src/app/error.module.css`, `src/components/telemetry-badge/telemetry-badge.module.css`, `src/features/system-visualizers/components/heartbeat-bar.module.css`
- Modify `.tsx` with UI literals: `jd-matcher-form.tsx`, `basics-form.tsx`, `template-gallery.tsx`, `builder-toolbar.tsx`, `cover-letter-workbench.tsx`, `footer.tsx`; and every file using a `prism-*` class
- Modify: `src/app/layout.tsx` (stop mounting `AmbientBackgroundLazy`; leave its files for part 6)
- Create: `src/styles/__tests__/no-literal-colors.test.ts`

**Look for the shared classes** (match the mockup, light option; keep every selector and its box geometry unless a line here says otherwise):
- `.btn`: pill, label-large type at weight 700, no border. `--primary` = primary/on-primary. `--secondary` = secondary-container/on-secondary-container. `--ghost` = transparent, primary text. Hover mixes 8% of the text colour into the container, press 12%. On press the corner radius animates from full to `corner-large` with the fast spatial spring (use a pixel radius ≥ half the height at rest, e.g. 28px, so it interpolates). No `scale()` presses, no glow. Disabled: 12% container, 38% content.
- `.header`: flat `surface-container` pill, level2 shadow when scrolled, no blur. Active nav link = secondary-container pill. `.header__cta` = primary. Mobile menu = surface-container-high, `corner-extra-large`.
- `.feature-card`, `.tag`, `.section-bar__left`, `.blog-*`: tonal containers instead of 1px borders (`surface-container-low` cards at `corner-extra-large`; tags `surface-container-high`; active filter pills primary).
- `.hero__cv-img`: drop the grayscale filter.
- `.marquee-bar`, `.footer`: `surface-container-low`. `ShutterGlyphFooter` gets `background`/`ink` as `var(--md-sys-color-surface-container-low)` / `var(--md-sys-color-on-surface)` if it only uses them in CSS; if it parses them (canvas), keep hexes taken from the generated tokens in one constant with a comment.
- `motion.css`: delete everything `.prism-*`/`--prism-*` and the blur in `ez-fade-up-soft`; keep the other keyframes and the reduced-motion block. Remove `prism-*` classes from all `.tsx`, and `--prism-*` from the bridge.
- Delete every `backdrop-filter`. Modal scrims become `color-mix(in srgb, var(--md-sys-color-scrim) 40%, transparent)`. Popover/menu/dialog shadows become elevation tokens (menus level2, dialogs level3).
- Green/orange `rgba()` tints become the matching `status-*-container` / accent tokens. Selected-template badges and floating buttons over thumbnails use `inverse-surface`/`inverse-on-surface` or `primary`/`on-primary`.
- `--primitive-*`, `--color-*`, `--font-family-code` uses: replace with system tokens of the obvious same meaning.

**Paper stays paper.** White page backgrounds and dark ink that depict a CV sheet are document content, not UI. Name them once in `tokens.css`: `--ezcv-paper: #ffffff`, `--ezcv-paper-ink: #111827`, `--ezcv-paper-muted: #4b5563`, `--ezcv-paper-rule: #1e293b`, `--ezcv-paper-placeholder: #f1f5f9`, and use those in the thumbnails, `pdf-live-canvas`, paper skeleton and cover-letter sheet. They do not change with the theme.

- [ ] **Step 1: Write the failing test** `no-literal-colors.test.ts`: scan `src/**/*.css` and `src/**/*.tsx` for `#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(`, ignoring comments; report `file:line` for each hit outside an `ALLOWED` map of path → reason. Allowed: `src/styles/tokens.generated.css`, `src/styles/tokens.css` (paper), `src/lib/pdf-engine/**`, `pdf-page-overlay.module.css`, `pdf-inline-field-editor.{tsx,module.css}`, `pdf-block-action-bar.module.css`, `design-panel.tsx`, `template-mini-preview.tsx`, the CV default colours in `cover-letter-workbench.tsx`, `src/components/ghost-fibers/**`, `shutter-glyph-footer.tsx`. In-page anchors like `href="#"` must not match. Second test: no `backdrop-filter`, `prism-` or `--border-glow` glow colour remains in `src` outside `ghost-fibers`. Empty `KNOWN_UNDEFINED` in `css-variables.test.ts`.
- [ ] **Step 2: Run** `npm test` — fails listing today's literals.
- [ ] **Step 3: Implement** file by file until the list is empty.
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` — pass.
- [ ] **Step 5: Commit** `feat(design): re-theme shared styles, drop glow and glass, replace literal colours`

---

### Task 5: Component foundation, buttons and the catalog page

**Files:**
- Modify: `package.json` (dependency `react-aria-components` `^1.23.0`), `src/app/layout.tsx`
- Create: `src/lib/cx.ts` + `src/lib/__tests__/cx.test.ts`
- Create: `src/components/aria-provider/{aria-provider.tsx,index.ts}`
- Create: `src/components/button/{button.tsx,link-button.tsx,button.module.css,index.ts}`
- Create: `src/components/icon-button/{icon-button.tsx,toggle-icon-button.tsx,icon-button.module.css,index.ts}`
- Create: `src/components/fab/{fab.tsx,fab.module.css,index.ts}`
- Create: `src/app/dev/ui/page.tsx`, `src/app/dev/ui/_catalog/{catalog.tsx,catalog.module.css,catalog-section.tsx,colors-section.tsx,buttons-section.tsx}`

**Conventions for Tasks 5–8** (the consistent pattern the spec asks for):
- One folder per component; `index.ts` exports the component(s) and prop types. Import from the folder (`@/components/button`). Do **not** add them to `src/components/index.ts`: that barrel is imported by light pages and would pull React Aria into them.
- Files start with `'use client'`. Import React Aria by subpath (`react-aria-components/Button`).
- Props extend the React Aria component's props with `className?: string` (a plain string) and drop its `style`-function form. Names: `variant`, `size: 's' | 'm' | 'l'`, `icon: ReactNode`. Events and state keep React Aria's names (`onPress`, `isDisabled`, `isSelected`, `onSelectionChange`).
- State styling uses React Aria's `data-hovered`, `data-pressed`, `data-focus-visible`, `data-selected`, `data-disabled`, `data-invalid`. State layers: `color-mix(in srgb, <container>, <content> var(--md-sys-state-hover-opacity))`.
- Each CSS Module defines component tokens at the top of the root class; variants override only those.
- Touch targets ≥ 48×48 CSS px on `(pointer: coarse)`. `(forced-colors: active)` keeps borders/focus visible.

**Interfaces:**
- `cx(...parts: Array<string | false | null | undefined>): string`
- `AriaProvider({ locale, children })` — wraps `I18nProvider`; mounted in `layout.tsx` around the app with next-intl's `locale`.
- `Button({ variant = 'filled', size = 'm', icon, isLoading, children, ...ButtonProps })`, variants `'filled' | 'tonal' | 'outlined' | 'text' | 'elevated'`. `isLoading` maps to React Aria's `isPending`: keeps width, shows a spinner over the hidden label, ignores presses, stays focusable. Heights 32/40/56, `min-height` not `height`; label may wrap.
- `LinkButton({ href, variant, size, icon, children, ...})` — same look on `next/link`, sharing `button.module.css`.
- `IconButton({ 'aria-label': string /* required */, variant = 'standard' | 'filled' | 'tonal' | 'outlined', size, children })`; `ToggleIconButton` adds `isSelected`, `defaultSelected`, `onChange` and goes from round to `corner-medium` when selected.
- `Fab({ icon, label?, size = 'm' | 'l', 'aria-label'? })`: with `label` it is the extended FAB; TypeScript requires `aria-label` when `label` is absent (discriminated union). primary-container, `corner-large`/`corner-extra-large`, level3.
- Shape morph on press for all: pixel corner radius from pill to a tighter corner with the fast spatial spring.
- `/dev/ui`: `page.tsx` calls `notFound()` when `process.env.NODE_ENV === 'production'`, before rendering `<Catalog />` (loaded with `next/dynamic`). Has `robots: { index: false }`. `CatalogSection({ id, title, children })`; `Catalog` renders sections in one column with a theme toggle (`useTheme`). `ColorsSection` shows every system and status role as a swatch with its name and its on-colour text, and the mockup's hexes (`#3d5afe`, `#dde1ff`, `#d8f08f`, `#ffdcb0`, `#f2dbff`, `#ebe9f2`) beside the generated equivalents. `ButtonsSection` shows every variant × size × state (default, icon, disabled, loading), plus in a 280px-wide box: `Tải xuống bản CV tiếng Việt đã chỉnh sửa gần nhất của bạn`, `履歴書をダウンロードする`, `이력서 다운로드하기`.

- [ ] **Step 1: Write failing test** `cx.test.ts`: joins truthy parts with one space; ignores `false`, `null`, `undefined`, `''`; `cx()` is `''`. Implement.
- [ ] **Step 2: Implement** the provider, buttons and catalog.
- [ ] **Step 3: Verify in a browser** (`npx next dev -p 3101`, open `/dev/ui`): no console errors or hydration warnings with `NEXT_LOCALE` cookie `vi` and `ja`; Tab reaches every button with a visible ring; Enter/Space press; a loading button ignores presses; the long labels stay inside the 280px box; both themes. Report what was checked.
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`; then `npx next start -p 3102` and `curl -s -o /dev/null -w "%{http_code}" localhost:3102/dev/ui` → `404`.
- [ ] **Step 5: Commit** `feat(ui): button family on React Aria and a dev catalog page`

---

### Task 6: Shapes, avatar, badge, divider, chips, segmented button, tabs, card

**Files:**
- Create folders under `src/components/`: `shape/` (`shape-paths.ts`, `shape.tsx`, `shape.module.css`, `index.ts`, `__tests__/shape-paths.test.ts`), `avatar/` (+ `initials.ts`, `__tests__/initials.test.ts`), `badge/`, `divider/`, `chip/`, `segmented-button/`, `tabs/`, `card/`
- Create: `src/app/dev/ui/_catalog/{shapes-section.tsx,selection-section.tsx,cards-section.tsx}`; modify `catalog.tsx`

**Interfaces:**
- Consumes: conventions, `cx`, `StatusRole`, `[data-status]` variables.
- `shape-paths.ts`: `SHAPE_NAMES = ['circle','flower','cookie','clover','soft-burst','pill'] as const`, `type ShapeName`, `shapePath(name): string` — an SVG path in a 0–100 box. Generate the lobed shapes from polar formulas (`r = R·(1 + a·cos(n·θ))`, n = 8 for flower, 12 for cookie, 4 for clover, 10 for soft-burst) smoothed as cubic segments; not traced from Google's assets.
- `Shape({ name, size, className, style, children })`: clips with an SVG `<clipPath clipPathUnits="objectBoundingBox">` (unique id via `useId`), children centred.
- `initials(name: string): string`: first letter of first and last word, upper-case; one word → up to 2 letters; CJK/Hangul name → first character; blank → `''`. Must be grapheme-safe (`Intl.Segmenter`, with `Array.from` fallback).
- `Avatar({ name, src?, shape = 'flower', size = 40, tone = 'primary' | 'secondary' | 'tertiary' })`: `role="img"` with `aria-label={name}`; falls back to initials if the image errors.
- `Badge({ children?, status?: StatusRole, 'aria-label'? })`: no children → 8px dot.
- `Divider({ orientation = 'horizontal', inset? })` on React Aria `Separator`.
- `Chip({ variant = 'assist' | 'suggestion', icon, status?, onPress, children })`; `FilterChip({ icon, count?, isSelected, onChange, children })` (toggle button; selected = primary container colours, a check icon replaces `icon`); `InputChip({ children, onRemove, removeLabel: string })`.
- `SegmentedButton<T extends string>({ items: Array<{ id: T; label: string; icon?: ReactNode; count?: number; isIconOnly?: boolean }>, selectionMode = 'single', selectedKeys: T[], onSelectionChange: (keys: T[]) => void, disallowEmptySelection = true, 'aria-label': string })`. Connected group as in the reference screenshot: 2px gaps, inner corners `corner-small`, outer ends full, the selected segment becomes a full pill in primary. Scrolls horizontally rather than overflowing on narrow screens.
- `Tabs`, `TabList<T>({ items: Array<{ id, label, icon?, count? }>, variant = 'primary' | 'secondary', 'aria-label' })`, `TabPanel` on React Aria Tabs. Primary: icon above label and a rounded indicator as wide as the label, which slides (React Aria `SelectionIndicator`).
- `Card({ variant = 'filled' | 'elevated' | 'outlined', status?: StatusRole, children })`; `CardLink({ href, …same })` on `next/link`; `CardButton({ onPress, …same })`. `corner-extra-large`, 16px padding; `status` sets `data-status` and uses its container colours.

- [ ] **Step 1: Write failing tests.** `shape-paths.test.ts`: every name returns a path starting with `M` and ending with `Z`, all numbers finite and within [0, 100], and all paths differ. `initials.test.ts`: `'Nguyễn Đình Hiếu'` → `'NH'`; `'đoàn'` → `'ĐO'`; `'Ánh'` typed in decomposed form (`'A\u0301nh'`) → `'Á'` + `'N'` compared after NFC; `'山田 太郎'` → `'山'`; `'김민수'` → `'김'`; `'  '` → `''`.
- [ ] **Step 2: Run, implement, run** `npm test`.
- [ ] **Step 3: Catalog**: shapes at 40/72/120px; avatars; cards for all 8 statuses reproducing the mockup's document cards (kicker, title, meta, score badge); the filter row from the reference (search field omitted) with counts. Verify in a browser, both themes, 390px width, keyboard (arrow keys move within tabs and segments), no console errors.
- [ ] **Step 4: Run** `npm run lint`, `npm run typecheck`, `npm run build` — pass.
- [ ] **Step 5: Commit** `feat(ui): shapes, avatar, badge, divider, chips, segmented button, tabs and cards`

---

### Task 7: Form controls

**Files:**
- Create folders under `src/components/`: `text-field/`, `select/`, `checkbox/`, `radio-group/`, `switch/`, `slider/`; shared field chrome in `src/components/field/{field.module.css,index.ts,field-messages.tsx}`
- Create: `src/app/dev/ui/_catalog/forms-section.tsx`; modify `catalog.tsx`

**Interfaces:**
- `TextField({ label: string, variant = 'filled' | 'outlined', type = 'text' | 'email' | 'password' | 'search' | 'url' | 'tel', multiline?: boolean, rows = 3, supportingText?, errorMessage?, leadingIcon?, trailing?: ReactNode, placeholder?, value, defaultValue, onChange: (value: string) => void, isRequired, isDisabled, isInvalid, name, autoComplete, hideLabel? })`. The label sits above the text inside the container and floats down when empty and unfocused (CSS only, via `:placeholder-shown`; an empty placeholder is rendered as a single space). `errorMessage` implies invalid. Multiline grows with content (`field-sizing: content`, min rows). Font size ≥ 16px at ≤ 899px width (iOS zoom rule in `globals.css`). `hideLabel` keeps it as the accessible name. Password reveal is composed by callers through `trailing`.
- `Select<T extends string>({ label, items: Array<{ id: T; label: string; icon?, description? }>, selectedKey: T | null, onSelectionChange: (key: T) => void, placeholder: string, variant, supportingText, errorMessage, isDisabled, name, hideLabel })`: React Aria Select + Popover + ListBox; list as wide as the trigger at minimum, `corner-large`, selected item secondary-container with a check.
- `Checkbox({ children, isSelected, isIndeterminate, isInvalid, onChange })`, `RadioGroup({ label, value, onChange, orientation, children })` + `Radio({ value, children })`, `Switch({ children, isSelected, onChange })` (M3 52×32 track, thumb grows when on/pressed, check icon in the thumb when on).
- `Slider({ label, value, onChange, onChangeEnd?, minValue, maxValue, step, formatOptions?, showValue = true })`: Expressive slider, 16px track, vertical bar handle with a gap each side; `ticks` for discrete.

- [ ] **Step 1: Implement**, following the Task 5 conventions.
- [ ] **Step 2: Catalog**: every control in default, filled, disabled, invalid states, both field variants; a 390px-wide column; a Vietnamese error message two lines long.
- [ ] **Step 3: Verify in a browser**: label/for association and `aria-describedby` to the supporting/error text (check the accessibility snapshot); Select opens with Enter/Space/Down, type-ahead works, Escape closes and returns focus; slider moves with arrows; both themes; no console errors.
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` — pass.
- [ ] **Step 5: Commit** `feat(ui): text field, select, checkbox, radio, switch and slider`

---

### Task 8: Overlays, feedback and navigation

**Files:**
- Create folders under `src/components/`: `dialog/`, `sheet/`, `menu/`, `tooltip/`, `popover/`, `snackbar/` (+ `snackbar-queue.ts`, `__tests__/snackbar-queue.test.ts`), `progress/`, `navigation-rail/`, `navigation-bar/`, `top-app-bar/`
- Modify: `src/components/skeleton/skeleton.module.css` (pulse of `surface-container-high`→`highest`, no white/black shimmer), `src/app/layout.tsx` (mount `SnackbarRegion`, lazily, only once a message is queued)
- Create: `src/app/dev/ui/_catalog/{overlays-section.tsx,feedback-section.tsx,navigation-section.tsx}`; modify `catalog.tsx`

**Interfaces:**
- `Dialog({ title: string, icon?, isOpen, onOpenChange, size = 's' | 'm' | 'l', fullScreenOnMobile = false, isDismissable = true, closeLabel: string, actions?: ReactNode, children })`: surface-container-high, `corner-extra-large`, scrim, content scrolls while title and actions stay. `role="dialog"` named by the title. `AlertDialog` = same with `role="alertdialog"`, not dismissable by outside click.
- `Sheet({ side = 'bottom' | 'right', title, isOpen, onOpenChange, closeLabel, children })`: Modal based; bottom sheet has a drag handle (decorative), respects `env(safe-area-inset-bottom)`.
- `MenuButton({ trigger: ReactNode, 'aria-label': string, items: MenuEntry[], placement? })` where `type MenuEntry = { kind?: 'action'; id; label; icon?; description?; href?; onAction?; isDanger?; isDisabled? } | { kind: 'divider'; id } | { kind: 'radio-group'; id; label; value; options: Array<{ id; label }>; onChange }`. `href` items render as links through Next's client navigation.
- `Tooltip({ content: string, children })` (plain, opens on hover and focus) and `RichTooltip({ title?, content: ReactNode, triggerLabel: string, icon? })` — press-to-open popover, so it works on touch.
- `Popover({ trigger, placement, 'aria-label', children })`.
- `snackbar-queue.ts` (pure, no React): `createSnackbarQueue({ maxVisible = 1 })` → `{ add(message: SnackbarMessage): string; close(id): void; subscribe(fn): () => void; getSnapshot(): readonly QueuedSnackbar[] }`, `type SnackbarMessage = { text: string; actionLabel?: string; onAction?: () => void; closeLabel: string; timeoutMs?: number }`. Default timeout 5000ms; a message with an action has a minimum of 10000ms. Exports the singleton `snackbars`. `getSnapshot` returns a stable reference between changes. Timers belong to the region component, which pauses them on hover/focus. Written in-house because React Aria's toast API is still marked `UNSTABLE_`.
- `SnackbarRegion({ 'aria-label': string })`: `role="status"` (polite) live region, inverse-surface, bottom centre above mobile bars.
- `LinearProgress({ value?, 'aria-label' })`, `CircularProgress({ value?, size, 'aria-label' })` (no `value` = indeterminate), `LoadingIndicator({ size, 'aria-label' })` — Expressive morphing shape cycling through `shapePath` shapes; with reduced motion it is a static shape with an opacity pulse.
- `NavigationRail({ items: Array<{ id; label; icon: ReactNode; href; badge?: number }>, activeId, fab?: ReactNode, header?, footer?, 'aria-label' })`, `NavigationBar({ items (3–5), activeId, 'aria-label' })`: `<nav>` with `next/link`, `aria-current="page"`, icon in a 56×32 pill (secondary-container when active, primary-container colours in dark as in the reference), label below; labels may wrap to two lines.
- `TopAppBar({ title, size = 'small' | 'large', leading?, trailing?, headingLevel = 1 })`: large uses display-small bold like the reference's "Strings".
- Navigation components are shown in the catalog only; do not wire them into screens.

- [ ] **Step 1: Write failing tests** `snackbar-queue.test.ts`: only `maxVisible` messages in the snapshot, the rest wait; closing the visible one promotes the next; closing an unknown id does nothing; `subscribe` fires on add and close and stops after unsubscribe; two `getSnapshot()` calls without a change return the same reference; effective timeout is 5000 default, 10000 when an action is present with `timeoutMs: 3000`.
- [ ] **Step 2: Run, implement, run** `npm test`.
- [ ] **Step 3: Catalog and browser check**: dialog traps focus, Escape and scrim close it, focus returns to the trigger; `AlertDialog` ignores the scrim; long content scrolls inside; menu arrow keys/type-ahead/Escape; radio group in the menu announces checked; tooltip on keyboard focus; three snackbars queue; both themes; 390px width; reduced motion emulated; no console errors.
- [ ] **Step 4: Run** `npm run lint`, `npm run typecheck`, `npm run build` — pass.
- [ ] **Step 5: Commit** `feat(ui): dialogs, menus, tooltips, snackbars, progress and navigation`

---

### Task 9: Documentation

**Files:**
- Modify: `frontend/AGENTS.md` (section 1's `components/` and `styles/` lines, all of section 2), `docs/02-architecture.md` (the `components/` row and a short design-system paragraph, in Vietnamese like the rest), `frontend/README.md` if it describes the look or fonts

Section 2 of `AGENTS.md` must say: the three token layers and which file each lives in; `npm run tokens`; status roles and `src/lib/status-role.ts`; use a component from `src/components/` before styling a control by hand, import it by folder; the conventions list from Task 5; the catalog at `/dev/ui` and that a new component is added there; `legacy-bridge.css` is for un-migrated screens only, new code uses `--md-sys-*`; paper tokens; the React 19 hook-hygiene bullets stay as they are. Leave the auto-generated Next.js block untouched.

- [ ] **Step 1: Write the docs**, checking each named file, script and token exists.
- [ ] **Step 2: Run** `npm run lint`, `npm test` — pass.
- [ ] **Step 3: Commit** `docs: describe the Material 3 Expressive design system`

---

## Final verification (after all tasks)

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` — all pass.
- Screenshots of home, templates, blog, login, register, dashboard, dashboard templates, applications, CV builder, cover letter builder, public viewer and settings, light and dark, desktop and (main ones) 390px, compared with the "before" set. Expected: same layout, new look, nothing unreadable or broken, no new console errors.
- First load with no stored theme is light with no dark flash; with stored `dark` it is dark.
- JS size per route compared with the baseline and reported.
- `/dev/ui` is 404 under `next start`.
