# Material 3 Expressive foundation (UI redesign, part 0) — design

Date: 2026-12-24 · Status: approved by the owner

## Intent

The owner wants a big refactor of EzCV's web UI toward Google's Material 3 Expressive
style (the reference is a dark "Strings" translation-tool screen: tonal colour that carries
meaning, very rounded containers, pill navigation indicator, pill filter chips with counts,
flower/cookie-shaped avatars, large bold type). The reason given is friendliness: today's
UI is strict black-and-white with glassmorphic chrome and glow accents, which reads cold and
technical for job seekers.

Visual references (in the repo):

- The owner's reference screenshot:
  `docs/superpowers/specs/assets/2026-12-24-m3-reference-strings.png`
- The approved mockup, option **B (light)** of the dashboard:
  `docs/superpowers/specs/assets/2026-12-24-m3-dashboard-mockup.html` (open in a browser;
  option A in the same file is the dark variant, kept for the dark scheme's feel)

Decisions already made in conversation:

- **Colourful, meaning-carrying colour** (not a restrained single-accent palette).
- **Light theme is the default**; dark stays available through the existing toggle.
- **Relayout, not just reskin**, for the whole site. Because that is many projects, the work
  is split into parts, each designed and approved on its own:
  0. Foundation: the design system (this document)
  1. Workspace shell + Dashboard
  2. Job Tracker
  3. CV builder
  4. Cover letter builder
  5. Template gallery + AI Agents settings
  6. Home, blog, auth, public CV viewer
- **Component approach B**: React Aria Components for behaviour and accessibility, all
  visuals written in-house with CSS Modules and CSS custom properties.
- The owner asked for this foundation to be built as components with clean code that is
  easy to maintain and update later.

Part 0 delivers the design system and applies it as a **site-wide reskin**: every screen
takes the new colours, type, shapes and controls at once, without relayout. Parts 1–6 then
relayout screen by screen on top of it, so the site is never half old, half new.

## Goals

- A token system in three layers (below) with a light and a dark scheme generated from one
  seed colour, so changing the brand colour later is a one-line change plus a regenerate.
- Semantic status colours shared across the site (ATS score bands, document kind, the five
  Job Tracker stages).
- A component library in `src/components/` covering every control the site uses today
  (inventory below), styled as Material 3 Expressive.
- Google Sans Flex as the UI font.
- Light theme by default.
- The whole existing site re-themed: old token names point at the new roles, hard-coded
  colours replaced, the global `.btn` classes restyled to match the new Button.
- An internal catalog page showing every component in both themes, for review and for
  future maintenance.

## Non-goals

- Relayout of any screen (parts 1–6).
- Replacing each feature's own hand-styled buttons, inputs and dialogs with the new
  components. That happens screen by screen in parts 1–6, when each screen is relaid out.
  Part 0 only re-tokens them so they match.
- Changing the 32 CV templates, the PDF engine, or the PDF-matched `@font-face` fonts in
  `globals.css` used by the inline PDF overlay editor.
- Switching icon sets. lucide-react stays (Material Symbols could be revisited later; it is
  not needed for the look).
- New features or copy changes. i18n strings change only where a component needs a new
  label (for example an accessible name).

## Anti-goals (would make this a failure even if it works)

- Any feature stops working, or keyboard/screen-reader access gets worse than today.
- Components that leak feature knowledge (a Button that knows about CVs), or features that
  reach into component internals. That recreates today's duplication problem.
- Colour that only decorates. Every non-neutral colour on a status surface must mean
  something from the status map, and meaning is never carried by colour alone (a label or
  icon goes with it).
- Text that fails WCAG AA contrast in either theme.
- A visible theme flash on load, or a large bundle-size regression from the new library.

## Constraints

- Next.js 16.4 App Router, React 19.3, CSS Modules + global CSS in `src/styles/`, no
  Tailwind. Keep it that way.
- `eslint-plugin-boundaries`: `components/` must not import `features/` or `app/`. The new
  components live in `components/` and stay pure.
- Six UI languages (vi, en, zh-CN, zh-TW, ja, ko). Every component must handle long
  Vietnamese strings and CJK text; the font stack keeps the current CJK fallbacks after
  Google Sans Flex.
- CSP: `style-src` allows Google Fonts, but `next/font` self-hosts, which is what we use.
- Today's `data-theme` attribute and `useTheme` (`src/lib/theme.ts`) stay the mechanism;
  only the default flips.
- Tests run with `node --test` on `.ts` files (no DOM test runner). Visual checks are
  manual or via Playwright screenshots.

## Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Write every component by hand (React + CSS Modules) | No new dependency, full control; but focus trapping, keyboard navigation in menus/selects, tooltips, Escape handling stay ours to get right and keep right | Rejected |
| **B** | **React Aria Components (Adobe) for behaviour + own M3 Expressive styling** | Hard behaviour and accessibility maintained by a large team; our code is only the look. Cost: one dependency, and the team learns its `data-*` state attributes | **Chosen by the owner** |
| C | A ready-made Material library (MUI, or community M3 web components) | MUI is closer to older Material and uses a different styling model, so Expressive would mean fighting it; the M3 Expressive web libraries are individual community projects, not Google's (Google's own Material Web has been in maintenance mode since 2024 with no Expressive support) | Rejected |

## Token architecture

Three layers, all CSS custom properties, in `src/styles/`:

1. **Reference tokens** (`--md-ref-*`): the raw tonal palettes (primary, secondary,
   tertiary, neutral, neutral-variant, error, plus the status palettes), tones 0–100.
   **Generated**, never hand-edited: a script in `frontend/scripts/` reads the seed colours
   and writes `tokens.generated.css` using Google's `@material/material-color-utilities`
   (dev dependency; checked-in output, so the app has no runtime dependency on it).
2. **System tokens** (`--md-sys-*`): Material 3 role names. Colour roles (`primary`,
   `on-primary`, `primary-container`, `surface`, `surface-container-low … highest`,
   `outline`, `outline-variant`, …) defined per theme under `:root` / `[data-theme="light"]`
   and `[data-theme="dark"]`; plus typescale (`display/headline/title/body/label` ×
   `large/medium/small`), shape scale (corner none → full), elevation, motion (durations,
   easing, spring curves).
3. **Component tokens**: local custom properties inside each component's CSS Module
   (for example `--button-container-color`), defaulting to system tokens. Variants change
   only these.

Seed colours: brand **indigo** (approximately `#3D5AFE`, as in the approved mockup). The
status palettes have their own seeds (below).

**Generation mode (designer's call):** the approved mockup is the target. M3's default
"tonal spot" scheme mutes the seed heavily and would not produce the mockup's indigo, so the
generator uses a seed-preserving variant (fidelity or vibrant, whichever lands closest to
the mockup) for the brand palette. Each status palette's seed is the hue used in the mockup.
No hand-edited overrides on top of the generated file: if a role does not look right, change
the seed or the variant and regenerate. The catalog page shows the generated palette next to
the mockup's colours for the review.

**Legacy bridge:** the current semantic names (`--bg-primary`, `--text-primary`,
`--interactive-bg`, `--border-primary`, `--prism-*`, `--signal-*`, …) are redefined in
terms of `--md-sys-*` roles in one file, so the 2,211 existing `var(--…)` uses re-theme
without touching feature CSS. Prism/glow tokens map to plain roles (no glows in M3). The
bridge is deleted when parts 1–6 have moved every screen off the old names.

## Status colours (agreed from the mockup)

Each status is a tonal role pair (`container` / `on-container`, plus a stronger accent for
badges), generated in both themes:

| Status role | Colour family | Used for |
|---|---|---|
| `success` | green | ATS score high (ready to send); Job Tracker *Offer* |
| `warning` | amber | ATS score medium, 65–84 (worth fixing); analyzer advice |
| `attention` | deep terracotta orange, clearly darker/redder than amber, clearly not `error` red | ATS score low, under 65 |
| `neutral` | grey (surface-container) | Not scored yet; drafts; Job Tracker *Saved* |
| `letter` | violet (tertiary) | Cover letters |
| `info` | blue (primary) | Job Tracker *Applied* |
| `progress` | teal or similar | Job Tracker *Interviewing* |
| `closed` | muted rose, low chroma | Job Tracker *Rejected* |

No saturated red for a low score or a rejection. Red (`error`) is reserved for real errors
(failed save, invalid input). The ATS band thresholds come from the analyzer today
(`features/cv-workbench/lib/ats-evaluator.ts`): 85 and up OPTIMAL → `success`, 65–84 GOOD →
`warning`, under 65 NEEDS_WORK → `attention` (owner's choice). This document does not
change the thresholds.

**Splitting today's red (designer's call):** today one token, `--p-status-gap` (28 uses),
marks both real errors and analyzer advice. It does not go through the legacy bridge. Each
use is reassigned by this rule:

- Something failed or is invalid (login form, import modal, connect-agent dialog, public
  viewer error, form validation) → `error`.
- Analyzer advice (missing-keyword counts, ATS warning lines, experience-form hints) →
  `warning`.
- A low score itself → the NEEDS_WORK role above.

## Typography

- `next/font/google` **Google Sans Flex** (subsets `latin`, `latin-ext`, `vietnamese`;
  variable `wght`, plus the `ROND` roundness axis), replacing Inter as the UI font. Current
  CJK fallbacks follow it in the stack. JetBrains Mono stays for code.
- The M3 typescale is defined in system tokens. Expressive emphasis means heavier weights
  for display and headline.
- Inter and the other Google Fonts `@import` in `globals.css` are removed only if nothing
  else uses them. The PDF-matched `@font-face` block stays.

## Shape and motion

- Shape scale per M3: extra-small 4, small 8, medium 12, large 16, large-increased 20,
  extra-large 28, extra-large-increased 32, extra-extra-large 48, full. Cards use 24–32,
  buttons and chips full.
- **Expressive shapes**: a small set of the M3 shape library (flower, cookie, clover,
  soft-burst, pill, circle) as SVG `clip-path` paths in one module, used by `Avatar` and
  available as decorative containers. Optional morph on hover/press.
- Motion: spring-like easing via CSS `linear()` curves (the "expressive" fast and default
  springs) for spatial changes, standard easing for colour and opacity. Buttons change
  corner radius on press (shape morph). Everything respects `prefers-reduced-motion`.
  This replaces the curves in `motion.css`.

## Component inventory

Each component is a folder in `src/components/<name>/` with `<name>.tsx`,
`<name>.module.css` and `index.ts`, wrapping the matching React Aria component where one
exists. Public props are small, variant-based and typed. The inventory comes from what the
site uses today:

| Component | Variants / notes | Replaces today |
|---|---|---|
| Button | filled, tonal, outlined, text, elevated; sizes S/M/L; leading icon; loading state | global `.btn*` (≈90 uses) + 58 per-feature button classes |
| IconButton | standard, filled, tonal, outlined; toggle | ad-hoc icon buttons |
| FAB | regular, extended (icon + label) | "Tạo CV mới" style primary actions |
| ButtonGroup / SegmentedButton | single and multi-select | grid/list toggle, small option groups |
| Chip | assist, filter (with count), input (removable), suggestion | filter pills, tags |
| Tabs | primary, secondary | `pill-tabs`, `role="tab"` sets |
| TextField | filled and outlined; text, email, password, search, multiline; label, supporting text, error, prefix/suffix icon | 58 text inputs, 17 textareas |
| Select | M3 menu-style select | 11 native `<select>` |
| Checkbox, Radio/RadioGroup, Switch | | 11 checkboxes, 1 radiogroup, 2 `aria-checked` toggles |
| Slider | continuous and discrete | 2 range inputs (design panel) |
| Card | filled, elevated, outlined; `status` prop picks a status role; interactive (link/button) | document cards, feature cards |
| Dialog | basic and full-screen (mobile) | 8 hand-written `role="dialog"` |
| Sheet | bottom sheet (mobile), side sheet | `workspace-more-sheet` |
| Menu | with icons, dividers, radio items | 2 menus / 13 menu items |
| Tooltip, Popover | plain and rich tooltip | `info-tooltip`, ad-hoc popovers |
| Snackbar | toast queue with action | 2 ad-hoc toasts |
| Progress | linear and circular, determinate/indeterminate; Expressive loading indicator | spinners, loading states |
| Skeleton | restyle of the existing one | `skeleton` |
| Avatar | shape (from the shape set), initials or image, tonal colour | account avatar |
| Badge, Divider | | small counts, separators |
| NavigationRail | items with icon + label, pill active indicator, optional FAB slot | Workspace sidebar (used in part 1) |
| NavigationBar | bottom bar for mobile | mobile workbench nav (used in part 1/3) |
| TopAppBar | small and large (with big title) | page headers (used from part 1) |

NavigationRail, NavigationBar and TopAppBar are built and shown in the catalog in part 0
but **wired into screens in part 1**, because putting them in place is relayout.

The catalog groups components by these names. A component exists in part 0 only if the
site uses it today or part 1 needs it. Nothing speculative.

## Applying the reskin (in part 0)

1. Generate tokens; add system tokens; add the legacy bridge; switch the font.
2. Flip the default theme to light: the bootstrap script in `src/app/layout.tsx` sets
   `dark` only when `localStorage.theme === 'dark'`, otherwise `light`; `src/lib/theme.ts`
   defaults to `light`. Users who chose a theme keep it.
3. Restyle the global `.btn`, `.tag`, card and form styles in `components.css` /
   `globals.css` to match the new components' look, so un-migrated screens are consistent.
4. Replace the ≈121 hard-coded colours in CSS Modules and ≈158 inline colour styles in
   `.tsx` with system or status tokens. The exception is colours that are CV/PDF content
   (template accent swatches, the colour picker value), which stay literal.
5. Remove glassmorphism and glow effects (backdrop blur, prism gradients, glow shadows)
   by mapping their tokens to flat M3 surfaces. Components that exist only for that effect
   (ambient background, liquid-glass navbar) are left in place but visually neutralised;
   their removal or replacement belongs to part 6.
6. Rewrite section 2 ("Design System & React 19 Rules") of `frontend/AGENTS.md`. It still
   tells agents to build a monochrome look with prism rims and border glow. It should
   describe the new system instead: tokens by layer, status roles, the component library and
   the catalog page, and "use a component from `src/components/` before styling a control by
   hand".

## Catalog page

A route at `/dev/ui` (rendered only when `NODE_ENV !== 'production'`; returns 404 in
production) that shows every component, every variant and state, and the full colour and
status palettes, with a theme toggle. Used for reviewing part 0 and as the reference when
building parts 1–6.

## Verification

- Unit test (node test runner): the token generator is deterministic for a given seed, and
  every `on-*` / container pair in both themes meets WCAG AA (4.5:1 for body text, 3:1 for
  large text and UI parts).
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` all pass. Boundaries
  stay clean.
- Keyboard pass on the catalog: every interactive component reachable and operable by
  keyboard, with a visible focus ring; dialogs trap and restore focus; Escape closes
  overlays.
- Screenshots of home, dashboard, job tracker, CV builder, cover letter builder, template
  gallery, settings, login and the public viewer, in light and dark, before and after.
  No screen broken, nothing unreadable.
- First load in light with no stored theme shows no dark flash. A stored `dark` still
  loads dark.
- Bundle size of the dashboard and CV builder routes is compared before and after and
  reported.

## Left to the builder

- Exact tone choices within each palette for each role, as long as contrast tests pass and
  the result matches the approved mockup's feel.
- The exact SVG paths for the shape set (drawn to match M3's shapes, not copied from
  proprietary assets).
- Internal API details of each component (prop names), following one consistent pattern
  across the library.
- Order of implementation inside part 0.
