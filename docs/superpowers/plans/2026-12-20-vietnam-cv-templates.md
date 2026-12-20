# Vietnamese CV Templates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add 14 original Vietnamese-style CV templates (coloured full-height sidebars, photo, contact icons), date of birth and gender fields, 8 Vietnamese sample CVs with illustrated portraits, and a "Phổ biến tại Việt Nam" gallery group.

**Architecture:** Extend the existing spec-driven `@formepdf` engine once (page-background sidebar stripe, typed contacts with SVG icons, star ratings, new header/heading variants), then express each template as a `TemplateStyleSpec` + `CvTemplate` entry. Pure logic lives in `.ts` modules with node tests; JSX rendering lives in new focused `.tsx` files so the already-large `pdf-headers.tsx` (769 lines) and `pdf-sections.tsx` (1860 lines) grow as little as possible.

**Tech Stack:** Next.js 16, React 19, `@formepdf/react` 0.28, Zod v4, next-intl (6 locales), node:test with `--experimental-strip-types`, Go backend JSON-schema validation, sharp + pdfjs-dist + @napi-rs/canvas for preview images.

**Spec:** `docs/superpowers/specs/2026-12-20-vietnam-cv-templates-design.md`

## Global Constraints

- Work on branch `feat/vn-templates` from `main`. No commits, pushes or PRs unless the owner asks (owner's standing rule); each task ends with a checkpoint instead.
- Never copy TopCV layouts, names, sample text or branding; no photos of real people.
- All CV text stays real text (no text as image/outline).
- Existing 32 templates must render the same as before unless they opt into a new capability.
- i18n: every new key in all 6 locales (vi, en, ja, ko, zh-CN, zh-TW); `npm test` includes the parity test.
- Tested `.ts` modules use relative runtime imports with `.ts` extensions (type-only `@/` imports are fine); tests live in `__tests__/*.test.ts` and run via `npm test`. JSX files are not unit-tested; they are verified by rendering.
- Frontend rules from `frontend/AGENTS.md`: `lib/` and `components/` never import `features/`; files under ~400 lines; no subcomponents declared inside render bodies.
- Template ids: `vn-sage, vn-navy, vn-teal, vn-elegant, vn-band, vn-single, vn-blush, vn-sunrise, vn-burgundy, vn-timeline, vn-graduate, vn-lavender, vn-minimal, vn-twotone` (spec table, in this order).
- Sample roles: `sales, marketing-content, accounting, hr, it-helpdesk, customer-service, design, fresh-graduate`.
- Gender values: `'male' | 'female' | 'other'`; vi labels Nam / Nữ / Khác.
- Preview images: 640×906 WebP at `frontend/public/templates/previews/<id>.webp`.
- Final verification: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` in `frontend`; `go test ./...` in `backend`.

## Review Focus

1. **No photo on a photo template** — a CV without `avatar` (or `showAvatar: false`) must collapse the photo slot cleanly; name/title stay aligned, no empty ring. → Task 6 verification row "no avatar".
2. **Two-page CV on a full-height-sidebar template** — sidebar colour continues to the bottom of page 2, sidebar sections keep flowing, header is not repeated. → Task 6 verification row "two pages"; stripe geometry tests in Task 3.
3. **User-picked colour that is very light or very dark** — sidebar/band ink switches for contrast (existing `isLightHex` logic); icons follow the ink colour. → Task 7 test `resolveVnInks picks dark ink on #f6dfe4 and white ink on #1e2f45`.
4. **Long Vietnamese names and addresses** (e.g. "Nguyễn Hoàng Bảo Ngọc", a 70-character address) — wrap inside the column, uppercase diacritics (Ễ, Ỹ) intact. → Task 6 verification row "long Vietnamese text".
5. **Existing English CV switched to a VN template** (no DOB/gender, `documentLanguage: 'en'`) — English headings, no empty icon rows; Letter paper and sidebar moved to the other side via the design panel keep the stripe under the sidebar. → Task 4 test `buildContactItems skips empty fields`; Task 3 tests for Letter width and right side.

---

### Task 1: Spike the engine features we depend on (throwaway)

**Files:**
- Create (throwaway, delete at end): `frontend/scripts/spike-vn.mjs` or a scratch CV in the dev editor
- Modify: `docs/superpowers/specs/2026-12-20-vietnam-cv-templates-design.md` (append "Spike results")

- [ ] **Step 1:** Render a two-page CV through the in-browser engine (dev server, `/cv-builder`) with a temporary hack: `Page backgroundImage` = a PNG data URI (left 40 % `#3f4a42`, rest white), `backgroundSize="fill"`. Check: stripe covers the full page including margins, appears on page 2, edge is crisp at 200 % zoom.
- [ ] **Step 2:** Same check through the server renderer (`POST /api/internal/render-pdf`, token from `deriveInternalRenderToken(INTERNAL_RENDER_SECRET, JWT secret)`).
- [ ] **Step 3:** Check a `View` with negative `marginLeft/marginRight` (= page margin) bleeds a header band to the page edges on page 1 only.
- [ ] **Step 4:** Check `Svg` renders a `<path d>` icon (lucide "phone", viewBox 24) at 9 pt in a given colour, and a diagonal `<polygon>`/path filling a header area.
- [ ] **Step 5:** Append results (works / fallback chosen) to the spec under "Spike results"; revert the hack.

Expected: all four work. If Step 1/2 fail, choose the fallback (absolutely positioned full-height `View` per page via `Fixed`, or `Svg` rect) and record it; Task 3's helper then returns that structure instead of a data URI.

### Task 2: Template render tool (baseline before engine changes)

**Files:**
- Create: `frontend/scripts/render-templates.mjs`
- Modify: `frontend/package.json` (devDependencies `"sharp": "0.35.5"`, `"@napi-rs/canvas": "0.1.100"` — versions already in `node_modules`; script `"render:templates": "node --env-file=.env.local scripts/render-templates.mjs"`)

**Interfaces:**
- Produces: CLI `npm run render:templates -- --ids <id,id|vn-all> --out <dir> [--role <role>|--payload <json file>] [--pages all]` writing `<dir>/<id>.webp` (page 1, 640×906) and `<dir>/<id>-p<n>.png` when `--pages all`.

- [ ] **Step 1:** Implement: load TS modules with the same `require.extensions['.ts']` transpile hook used by `scripts/export-schemas.mjs`; build the payload (`--payload` file, or Task 10's `createVnSampleCv(role)` + avatar PNG as data URI once it exists); derive the token with `deriveInternalRenderToken`; POST to `http://localhost:3000/api/internal/render-pdf`; rasterise with `pdfjs-dist/legacy/build/pdf.mjs` + `@napi-rs/canvas` at width 640; encode WebP with sharp (quality 82). Print nothing from env.
- [ ] **Step 2:** Run against `main` code for 6 existing templates (`harvard-ats-clean, chikorita, monolith-dark, ribbon-creative, pikachu, nordic-pastel`) with a fixed payload saved to `frontend/scripts/fixtures/regression-cv.json` (2 pages of content); output to `.superpowers/baseline/`.
Expected: 6 WebP + page PNGs that look like the gallery previews.
- [ ] **Step 3: Checkpoint** — files: script, fixture, package.json.

### Task 3: Sidebar stripe geometry + PNG encoder

**Files:**
- Create: `frontend/src/lib/pdf-engine/sidebar-stripe.ts`
- Test: `frontend/src/lib/pdf-engine/__tests__/sidebar-stripe.test.ts`

**Interfaces:**
- Produces:
  - `computeSidebarStripe(input: { pageWidthPt: number; marginPt: number; sidebarWidthPct: number; gapPt: number; side: 'left' | 'right' }): { startPt: number; endPt: number }` — stripe from the page edge on `side` to the middle of the column gap.
  - `encodeStripePng(input: { pageWidthPt: number; startPt: number; endPt: number; stripeHex: string; pageHex: string; widthPx?: number }): string` — `data:image/png;base64,…`, 1 px high, default `widthPx` 1200, uncompressed (stored) deflate blocks, CRC32 + Adler-32 computed in-module (works in browser and Node, no zlib).

- [ ] **Step 1: Write the failing tests**
  - `computeSidebarStripe left A4`: `{pageWidthPt: 595.28, marginPt: 45, sidebarWidthPct: 34, gapPt: 14, side: 'left'}` → `startPt === 0`, `endPt ≈ 45 + (595.28-90-14)*0.34 + 7` (±0.01).
  - `computeSidebarStripe right Letter`: `pageWidthPt: 612`, `side: 'right'` → `endPt === 612`, `startPt ≈ 612 - 45 - (612-90-14)*0.34 - 7`.
  - `encodeStripePng`: decoded bytes start with the PNG signature; IHDR width 1200, height 1, colour type 2; pixel 0 equals `stripeHex`, pixel 1199 equals `pageHex`, the pixel at `round(endPt/pageWidthPt*1200)+1` equals `pageHex`.
- [ ] **Step 2:** Run `npm test` → FAIL (module missing).
- [ ] **Step 3:** Implement both functions.
- [ ] **Step 4:** Run `npm test` → PASS.
- [ ] **Step 5: Checkpoint.**

### Task 4: Date of birth, gender, typed contacts and icons

**Files:**
- Modify: `frontend/src/contracts/cv.contract.ts` (personalInfo: `dateOfBirth: z.string().optional()`, `gender: z.enum(['male','female','other']).optional()`; export `GenderSchema`, `Gender`)
- Modify: `frontend/src/lib/cv-import/normalize-cv.ts` (`sanitizeImportedCvContent` keeps both fields; drops an invalid gender)
- Create: `frontend/src/lib/pdf-engine/contact-items.ts`, `frontend/src/lib/pdf-engine/contact-icons.ts`
- Modify: `frontend/src/lib/resume-presets.ts` (`buildUniqueHeaderContacts` becomes an adapter over `buildContactItems`, legacy order kept)
- Modify: `frontend/src/lib/pdf-engine/pdf-labels.ts`, `pdf-theme.ts` (`ResumePdfLabels`: `genderMale`, `genderFemale`, `genderOther`, `objectiveHeading`; vi: Nam, Nữ, Khác, Mục tiêu nghề nghiệp; en: Male, Female, Other, Career Objective; translate for ja/ko/zh-CN/zh-TW)
- Modify: `frontend/src/features/cv-workbench/components/editor/basics-form.tsx` (+ i18n `workbench` keys `dateOfBirth`, `dateOfBirthPlaceholder` "dd/mm/yyyy", `gender`, `genderUnset`, `genderMale/Female/Other`; vi label of location becomes "Địa chỉ")
- Modify: the canvas "contacts" popover editor (find via `popoverKind: 'contacts'`) to include the two fields if it lists personalInfo fields
- Run: `node frontend/scripts/export-schemas.mjs` → updates `backend/internal/modules/document/domain/schemas/resume-content.schema.json`
- Test: `frontend/src/lib/pdf-engine/__tests__/contact-items.test.ts`, extend `frontend/src/lib/__tests__/blank-cv.test.ts` only if blank CV fields change (they should stay empty strings or be absent)

**Interfaces:**
- Produces:
  - `type ContactKind = 'phone' | 'email' | 'dob' | 'gender' | 'location' | 'website' | 'linkedin' | 'github' | 'profile'`
  - `interface ContactItem { kind: ContactKind; value: string; label: string }` (`label` = localised field label for labelled-block layouts, e.g. "Điện thoại")
  - `buildContactItems(content: CvContent, labels: ResumePdfLabels, order?: 'vn' | 'legacy'): ContactItem[]` — `vn` order: phone, email, dob, gender, location, website, profiles; `legacy`: email, phone, location, website, legacy links, profiles, then dob, gender. Profile de-duplication identical to today's `buildUniqueHeaderContacts`.
  - `buildUniqueHeaderContacts(content: CvContent, labels?: ResumePdfLabels): string[]` = `buildContactItems(content, labels ?? {}, 'legacy').map(i => i.value)`.
  - `CONTACT_ICON_PATHS: Record<ContactKind, string[]>` — lucide path `d` strings, viewBox 0 0 24 24 (phone, mail, calendar, user, map-pin, globe, linkedin, github, link).
  - `labels` new fields: `genderMale`, `genderFemale`, `genderOther`, `objectiveHeading`, `phoneLabel`, `emailLabel`, `dobLabel`, `addressLabel` (vi: Điện thoại, Email, Ngày sinh, Địa chỉ).

- [ ] **Step 1: Write the failing tests** (`contact-items.test.ts`)
  - `vn order`: content with all fields → kinds `['phone','email','dob','gender','location','website']`; gender `'female'` with vi labels → value `'Nữ'`.
  - `legacy order matches old builder`: for the content of `createStarterCvForIndustry('business')` the adapter output equals a frozen array captured from today's implementation (copy the current output into the test before refactoring).
  - `buildContactItems skips empty fields`: personalInfo with only `fullName` and `email: ''` → `[]`.
  - `every ContactKind has an icon`: `Object.keys(CONTACT_ICON_PATHS)` covers all kinds, each non-empty.
  - Schema: `CvContentSchema.parse` accepts `gender: 'male'` and `dateOfBirth: '18/12/1997'`; rejects `gender: 'x'`; `sanitizeImportedCvContent` keeps `dateOfBirth` and drops `gender: 'x'`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement contract, sanitizer, contact items, icons, adapter, labels, editor fields, i18n; run the schema export.
- [ ] **Step 4:** `npm test` → PASS; `npm run typecheck` clean; in `backend` `go test ./internal/modules/document/...` → PASS.
- [ ] **Step 5:** Manual: in `/cv-builder`, fill date of birth + gender; an existing template (harvard-ats-clean) shows them in the contact line after location; clearing them removes them.
- [ ] **Step 6: Checkpoint.**

### Task 5: Spec vocabulary + document wiring (sidebar bleed, sidebar sections, avatar defaults)

**Files:**
- Modify: `frontend/src/lib/pdf-engine/template-specs.ts` (types only in this task)
- Create: `frontend/src/lib/pdf-engine/vn-layout.ts` (pure helpers)
- Modify: `frontend/src/lib/pdf-engine/resume-pdf-document.tsx`, `pdf-sections.tsx` (`resolveSectionTheme` treats `sidebarBleed` sidebars like `solid-primary`/`tinted` by ink), `pdf-headers.tsx` (`renderAvatar` uses spec defaults)
- Test: `frontend/src/lib/pdf-engine/__tests__/vn-layout.test.ts`

**Interfaces:**
- Produces (new optional `TemplateStyleSpec` fields; absent = today's behaviour):
  - `sidebarBleed?: boolean` — sidebar colour painted by the page-background stripe (Task 3) instead of a padded box.
  - `sidebarSectionKeys?: ResumeSectionOrderKey[]` — overrides `TWO_COL_SIDEBAR_KEYS`.
  - `contactStyle?: 'inline' | 'icon-rows' | 'labelled' | 'icon-inline'` (default `'inline'`).
  - `defaultAvatarShape?: 'circle' | 'rounded' | 'square'`; `avatarSizePt?: number`.
  - `secondAccent?: string` (fixed second colour, vn-twotone).
  - `summaryHeading?: 'summary' | 'objective'` — `'objective'` titles the summary section with `labels.objectiveHeading` unless the user set a custom title.
  - New enum values: `TemplateHeaderPlacement` + `'split'`; `TemplateHeaderStyle` + `'vn-sidebar-block' | 'vn-sidebar-stack' | 'vn-split' | 'vn-band-overlap' | 'vn-band-photo-left' | 'vn-photo-row' | 'vn-two-weight' | 'vn-centered' | 'vn-diagonal'`; `TemplateHeadingStyle` + `'pill-rule' | 'dot-badge' | 'trailing-rule' | 'underline-short'`; `TemplateSkillStyle` + `'stars'` (also add `'stars'` to `SkillDisplayStyleSchema` in the contract and the design panel's skill style options with i18n).
  - `resolveSidebarKeys(spec: TemplateStyleSpec, fallback: Set<ResumeSectionOrderKey>): Set<ResumeSectionOrderKey>`
  - `resolveAvatarShape(spec, design?: DesignConfig): 'circle'|'rounded'|'square'` — user choice wins, then spec default, then `'circle'`.
- Consumes: `computeSidebarStripe`, `encodeStripePng` (Task 3).

- [ ] **Step 1: Write the failing tests** (`vn-layout.test.ts`): `resolveSidebarKeys` returns the spec list when set and the fallback otherwise; `resolveAvatarShape` precedence (design `'square'` beats spec `'rounded'`; spec beats default).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement helpers and types. In `buildResumeFormeDocument`: when `spec.sidebarBleed && isTwoCol`, set `Page backgroundImage` to the stripe for the resolved side (`sidebarRight`), page colour `palette.pageBg`, stripe colour `palette.sidebarBg`, and render the side column without box background; use `resolveSidebarKeys` for main/side partition; pass avatar shape/size through to headers.
- [ ] **Step 4:** `npm test` → PASS; `npm run typecheck` clean.
- [ ] **Step 5:** Regression: `npm run render:templates -- --ids <6 baseline ids> --payload scripts/fixtures/regression-cv.json --out .superpowers/after-t5 --pages all`; compare with `.superpowers/baseline/` (pixel diff via sharp, 0 changed pixels expected; report any).
- [ ] **Step 6: Checkpoint.**

### Task 6: Vietnamese header variants with icon contacts

**Files:**
- Create: `frontend/src/lib/pdf-engine/pdf-headers-vn.tsx` (all `vn-*` header styles), `frontend/src/lib/pdf-engine/pdf-contact-rows.tsx` (icon rows, labelled blocks, icon-inline line; `Svg` icons from `CONTACT_ICON_PATHS`)
- Modify: `frontend/src/lib/pdf-engine/pdf-headers.tsx` (dispatch `vn-*` styles to `buildVnResumeHeader`; keep its own size), `resume-pdf-document.tsx` (`headerPlacement: 'split'` renders the sidebar part at the top of the side column and the main part at the top of the main column)

**Interfaces:**
- Consumes: `buildContactItems`, `CONTACT_ICON_PATHS` (Task 4); `resolveAvatarShape`, spec fields (Task 5).
- Produces: `buildVnResumeHeader(input: BuildResumeHeaderInput & { part?: 'sidebar' | 'main' | 'full'; contactItems: ContactItem[] }): React.ReactElement | null`.

Rendering rules (all variants): name, title, avatar and contacts carry the same `tagPdfField`/`tagPdfNode` keys as the existing header (`pdfFieldKeys.headerField('fullName' | 'title' | 'contacts')`, `pdfNodeKeys.section('profiles')`) so tap-to-edit works; avatar slot disappears when `renderAvatar` returns null; band variants bleed with negative margins only if the Task 1 spike confirmed it, otherwise stay inside margins.

| style | used by | layout |
|---|---|---|
| vn-sidebar-block | sage, navy, graduate | sidebar part: block in `mixHex(sidebarBg,'#ffffff',0.82)` with centred avatar (size from spec), name, title; then icon-rows contacts |
| vn-sidebar-stack | blush | sidebar part: avatar with white ring, name, title, icon-rows contacts, no tone block |
| vn-split | teal, elegant, burgundy | sidebar part: avatar + contacts (`labelled` for teal, `icon-rows` otherwise); main part: name (teal uppercase large) + title |
| vn-band-overlap | band | full: band in accent with name/title left and avatar right hanging 40 % below the band; contacts as icon rows at top of sidebar |
| vn-band-photo-left | sunrise | full: accent band, avatar left with white ring, name/title/icon-inline contacts right |
| vn-photo-row | single, timeline | full: avatar left, name in accent, title, icon-inline contact line; accent rule under |
| vn-two-weight | lavender | full: family name light + given name bold, letter-spaced title, avatar right; contacts as icon rows at top of sidebar |
| vn-centered | minimal | full: small centred avatar, letter-spaced name and title, icon-inline contact line centred, hairline rule |
| vn-diagonal | twotone | full: header filled `palette.headerBg`, `Svg` diagonal panel in `spec.secondAccent`, avatar with white ring on the right, name/title/contacts left |

- [ ] **Step 1:** Implement the contact-row renderer and the 9 variants.
- [ ] **Step 2:** `npm run typecheck`, `npm run lint` → clean.
- [ ] **Step 3: Verify by rendering** each variant through a temporary spec on an existing CV in the dev editor (or the render tool with `--payload`), checking: avatar present / **no avatar**, **two pages**, **long Vietnamese text** (name "Nguyễn Hoàng Bảo Ngọc", 70-char address), tap on name/title/contacts opens the right editor.
- [ ] **Step 4: Checkpoint.**

### Task 7: Heading variants, star ratings, VN inks

**Files:**
- Create: `frontend/src/lib/pdf-engine/vn-shapes.ts` (pure), `frontend/src/lib/pdf-engine/pdf-headings-vn.tsx`
- Modify: `frontend/src/lib/pdf-engine/pdf-primitives.tsx` (`SectionHeading` dispatches the 4 new heading styles to `renderVnHeading`; add `renderSkillStars` next to `renderSkillDots`), `pdf-sections.tsx` (skills section handles `'stars'`)
- Test: `frontend/src/lib/pdf-engine/__tests__/vn-shapes.test.ts`

**Interfaces:**
- Produces:
  - `starPolygonPoints(cx: number, cy: number, outerR: number, innerRatio?: number): string` — 10 points, first point straight up.
  - `resolveVnInks(bgHex: string): { ink: string; subInk: string }` — `#111827`/`#4b5563` on light backgrounds (`isLightHex`), `#ffffff`/`#e5e7eb` on dark.
  - `renderVnHeading(props: SectionHeadingProps): React.ReactElement` for `pill-rule` (pill + trailing hairline), `dot-badge` (filled circle 10 pt + title in accent), `trailing-rule` (title + hairline to the column end), `underline-short` (title with a 2 pt underline in `secondAccent` or accent, text width only).
  - `renderSkillStars({ level, color, trackColor, size }): React.ReactElement` — 5 stars, filled `level`.

- [ ] **Step 1: Write the failing tests**: `starPolygonPoints(10,10,10)` returns 10 coordinate pairs, first `10,0`; `resolveVnInks picks dark ink on #f6dfe4 and white ink on #1e2f45`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement shapes, headings, stars; heading titles keep `fieldKey` tagging like existing styles.
- [ ] **Step 4:** `npm test` → PASS; typecheck + lint clean.
- [ ] **Step 5: Checkpoint.**

### Task 8: The 14 template specs and catalog entries

**Files:**
- Create: `frontend/src/lib/pdf-engine/template-specs-vn.ts` (`VN_TEMPLATE_SPECS: Record<string, TemplateStyleSpec>` merged into `TEMPLATE_SPECS`)
- Create: `frontend/src/features/cv-workbench/lib/templates-vn.ts` (`VN_TEMPLATES: CvTemplate[]` appended to `RESUME_TEMPLATES`; `TemplateCategory` + `'vietnam'`)
- Create: `frontend/src/features/cv-workbench/lib/template-display.ts` + hook `useTemplateDisplay(tpl)` (localised `name`, `description`, `bestFor` for `vn-*`, catalog text otherwise)
- Modify: `frontend/src/i18n/messages/*/common.json` (`vnTemplates.<id>.{name,description,bestFor}` — names from the spec table; en names in brackets there; translate for ja/ko/zh-CN/zh-TW)
- Test: `frontend/src/features/cv-workbench/lib/__tests__/vn-templates.test.ts`

**Interfaces:**
- Consumes: spec fields and enum values from Tasks 5–7.
- Produces: `VN_TEMPLATE_IDS: readonly string[]` (14, in spec order), `isVnTemplate(id: string): boolean`.

Per-template values (colour = `colors` via `lightColors(accent, …)` with `sidebarBg`, `headerBg` set as below; all `columns: 2` except vn-single and vn-timeline; all `sidebarBleed: true` for coloured or tinted sidebars; `contactStyle` per Task 6 table; fonts `sans` except burgundy `serif`):

| id | side | width % | header | heading | skill | sidebar keys | avatar | summaryHeading | atsSafe/score |
|---|---|---|---|---|---|---|---|---|---|
| vn-sage | left | 36 | vn-sidebar-block (sidebar-only) | pill-rule | inline | education, skills, interests | circle 86 | objective | false/70 |
| vn-navy | left | 36 | vn-sidebar-block (sidebar-only) | dot-badge | bars | summary, skills, interests, languages | circle 86 | objective | false/68 |
| vn-teal | left | 36 | vn-split | solid-bar | stars | skills, languages, interests, certifications | square 96 | objective | false/70 |
| vn-elegant | left | 34 | vn-split | trailing-rule (uppercase) | inline | education, skills, languages, references | circle 72 | objective | true/88 |
| vn-band | left | 34 | vn-band-overlap (full-width) | trailing-rule | inline | education, skills, certifications, interests | circle 70 | objective | false/66 |
| vn-single | — | — | vn-photo-row | underline | inline | — | circle 60 | objective | true/92 |
| vn-blush | left | 35 | vn-sidebar-stack (sidebar-only) | underline | pills | skills, languages, interests | circle 80 | objective | false/72 |
| vn-sunrise | left | 33 | vn-band-photo-left (full-width) | clean (uppercase accent) | inline | skills, education, languages | circle 64 | objective | false/74 |
| vn-burgundy | right | 32 | vn-split | double-underline | inline | certifications, languages, skills | rounded 80 | summary | false/76 |
| vn-timeline | — | — | vn-photo-row | underline | inline | — | circle 58 | objective | true/84 (`sectionDecoration: 'timeline'`) |
| vn-graduate | left | 35 | vn-sidebar-block (sidebar-only) | clean | pills | skills, languages, interests, certifications | circle 80 | objective | false/72 |
| vn-lavender | left | 33 | vn-two-weight (full-width) | clean | dots | skills, languages, interests | circle 62 | objective | false/70 |
| vn-minimal | left | 32 | vn-centered (full-width) | trailing-rule (letter-spaced) | inline | education, certifications, skills, languages | circle 52 | objective | true/86 (`sidebarStyle: 'plain'`, no bleed) |
| vn-twotone | right | 32 | vn-diagonal (full-width) | underline-short | inline | education, skills, languages, certifications | circle 70 | objective | false/70 (`secondAccent: '#f2b84b'`) |

Default colours: from the spec table. vn-band: accent `#7f9a7e`, `sidebarBg #2d3540`, `pageBg #efefef` for main area handled by stripe page colour. vn-blush: `sidebarBg #f6dfe4`, accent `#c9788a`. vn-elegant/vn-minimal: no sidebar fill.

- [ ] **Step 1: Write the failing tests** (`vn-templates.test.ts`): `VN_TEMPLATE_IDS.length === 14` in spec order; each id has a `TEMPLATE_SPECS` entry and a `RESUME_TEMPLATES` entry with `category === 'vietnam'`; `atsSafe` true exactly for vn-elegant, vn-single, vn-timeline, vn-minimal; every locale's `common.json` has `vnTemplates.<id>.name/description/bestFor` non-empty; no catalog name contains "TopCV".
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement specs, catalog, display helper, i18n.
- [ ] **Step 4:** `npm test` → PASS; typecheck + lint clean.
- [ ] **Step 5:** Render all 14 with `npm run render:templates -- --ids vn-all --payload scripts/fixtures/regression-cv.json --out .superpowers/vn-t8 --pages all`; compare each against the brainstorm mockups; fix spacing.
- [ ] **Step 6: Checkpoint.**

### Task 9: Gallery and picker grouping

**Files:**
- Modify: `frontend/src/features/cv-workbench/components/templates/template-gallery.tsx`, `template-picker-panel.tsx`, the gallery modal, and any other place that prints `tpl.name` (use `useTemplateDisplay`)
- Modify: i18n category label key next to the existing category labels (vi "Phổ biến tại Việt Nam", en "Popular in Vietnam", translate others) and the ATS label key (vi "Đọc tốt với hệ thống lọc tự động", en "Reads well in applicant tracking systems")
- Create: `frontend/src/features/cv-workbench/lib/template-order.ts`
- Test: `frontend/src/features/cv-workbench/lib/__tests__/template-order.test.ts`

**Interfaces:**
- Produces: `orderTemplatesForLocale(templates: CvTemplate[], locale: string): CvTemplate[]` — vi: `vietnam` first (spec order), then the rest unchanged; other locales: unchanged. `orderCategoryTabs(tabs, locale)` — vi: `all`, `vietnam`, then existing order; others: existing order then `vietnam`.

- [ ] **Step 1: Failing tests** for both functions (vi vs en).
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** Implement and wire into gallery + picker; vn templates with `atsSafe` show the ATS label. **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Browser check `/templates` in vi and en (390 px and 1280 px): tab order, card names localised, filter pills still one scrolling row on mobile.
- [ ] **Step 6: Checkpoint.**

### Task 10: Vietnamese sample CVs, portraits, new-CV flow

**Files:**
- Create: `frontend/src/lib/vn-samples/index.ts` and one file per role `frontend/src/lib/vn-samples/<role>.ts`
- Create: `frontend/scripts/avatars/<role>.svg` (8 original flat illustrations) and `frontend/public/samples/avatars/<role>.png` (256×256, ≤40 KB, rasterised with sharp via `npm run render:avatars` → `scripts/render-avatars.mjs`)
- Create: `frontend/src/features/dashboard/lib/load-sample-avatar.ts`
- Modify: `frontend/src/features/dashboard/components/new-resume-modal.tsx` (role list when effective document language is vi: `docLang === 'vi'` or `'auto'` with UI locale vi), `dashboard-view.tsx` (create from role), i18n `workspace.dashboard.vnRoles.<role>` (vi role names; en/ja/ko/zh translations)
- Test: `frontend/src/lib/vn-samples/__tests__/vn-samples.test.ts`

**Interfaces:**
- Produces:
  - `type VnSampleRoleId = 'sales' | 'marketing-content' | 'accounting' | 'hr' | 'it-helpdesk' | 'customer-service' | 'design' | 'fresh-graduate'`
  - `VN_SAMPLE_ROLES: readonly VnSampleRoleId[]`
  - `VN_ROLE_TEMPLATE: Record<VnSampleRoleId, string>` — sales→vn-teal, marketing-content→vn-sage, accounting→vn-single, hr→vn-blush, it-helpdesk→vn-navy, customer-service→vn-sunrise, design→vn-lavender, fresh-graduate→vn-graduate
  - `VN_TEMPLATE_PREVIEW_ROLE: Record<string, VnSampleRoleId>` — per spec table "Default sample role"
  - `createVnSampleCv(role: VnSampleRoleId): { title: string; templateId: string; designConfig: DesignConfig; content: CvContent }` — `designConfig.documentLanguage: 'vi'`, `industry` nearest preset (sales/accounting/hr/customer-service→business, marketing-content/design→creative, it-helpdesk→tech, fresh-graduate→general), fresh-graduate `sectionOrder: ['summary','education','volunteer','experience','awards','skills','languages','certifications','projects','interests','references']`; `avatar: ''`.
  - `sampleAvatarUrl(role): string` → `/samples/avatars/<role>.png`; `loadSampleAvatar(role): Promise<string>` → data URI (fetch + FileReader).
  - `NewResumeChoice` gains `vnRole?: VnSampleRoleId`.

Content rules: fictional people and companies, realistic Vietnamese, each CV has objective, 2 experience entries (graduate: internship + activity), education, 5–7 skills with levels, date of birth, gender, a Vietnamese address; ~1 page; no TopCV names or text.

- [ ] **Step 1: Failing tests**: each role's CV passes `CvContentSchema.parse`; has non-empty `objective`, `dateOfBirth`, `gender`; `VN_ROLE_TEMPLATE` and `VN_TEMPLATE_PREVIEW_ROLE` point at ids in `VN_TEMPLATE_IDS` and cover all 14 templates / 8 roles; the PNG for every role exists and is ≤ 40 KB.
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** Write samples, portraits, loader, modal + dashboard wiring. **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Browser: dashboard → Tạo CV mới → Từ CV mẫu (vi) shows 8 roles; creating "Kế toán" opens vn-single with portrait; with document language English the old 5 industries show.
- [ ] **Step 6: Checkpoint.**

### Task 11: Preview images

**Files:**
- Create: `frontend/public/templates/previews/vn-*.webp` (14)
- Modify: `frontend/scripts/render-templates.mjs` (`--ids vn-all` defaults each id's role from `VN_TEMPLATE_PREVIEW_ROLE` and loads the role PNG as avatar)
- Modify: `frontend/src/features/cv-workbench/lib/__tests__/vn-templates.test.ts` (assert each preview file exists and is 640×906)

- [ ] **Step 1:** Add the file-existence/size assertion → `npm test` FAIL.
- [ ] **Step 2:** `npm run render:templates -- --ids vn-all --out public/templates/previews`.
- [ ] **Step 3:** `npm test` → PASS; look at all 14 images; re-render any that look off after fixing the spec.
- [ ] **Step 4: Checkpoint.**

### Task 12: Full verification and regression

- [ ] **Step 1:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` (frontend) and `go test ./...` (backend) → all pass.
- [ ] **Step 2:** Regression renders of the 6 baseline templates vs `.superpowers/baseline/` → 0 changed pixels (or each difference explained and accepted by the owner).
- [ ] **Step 3:** Browser pass on all 14 templates in `/cv-builder` at 1280 px and 390 px: colour change (light and dark pick), avatar on/off, two-page CV, tap-to-edit on name/contacts/sections, PDF export opens with selectable Vietnamese text.
- [ ] **Step 4:** Delete throwaway spike files and `.superpowers/` render outputs; report to the owner in Vietnamese with screenshots of a few templates; ask before committing.
