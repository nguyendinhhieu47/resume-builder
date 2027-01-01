<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# EzCV Next.js 16 Frontend — Clean Architecture & Coding Rules

## 1. Feature-Sliced Co-location & Dependency Boundaries (`eslint-plugin-boundaries`)

```text
frontend/src/
├── app/                     # Thin Next.js 16 App Router pages, layouts, and BFF Route Handlers (/api/*)
├── contracts/               # Zod v4 schemas & inferred TS types (Single Source of Truth — zero UI imports)
├── components/              # Domain-agnostic UI primitives, one folder each (button, text-field, dialog, header, pdf-live-canvas)
├── lib/                     # Shared logic: api-client, auth, workspace (storage and saving), pdf-engine, cv-import, ai, security
├── features/<slice>/        # Domain slices (cv-workbench, cover-letter, dashboard, job-tracker, agent-integrations, public-viewer, portfolio, blog, auth)
│   ├── components/          # Feature-scoped React components & CSS Modules
│   ├── hooks/               # Feature state hooks composing pure reducers/mutators
│   ├── lib/                 # Pure domain calculators, reducers, mutators, and __tests__/
│   └── index.ts             # Public barrel (cross-feature imports MUST go through index.ts)
├── styles/                  # Design tokens + global CSS (see section 2)
├── i18n/                    # next-intl dictionaries (vi / en / zh-CN / zh-TW / ja / ko), see section 6
├── mocks/                   # Starter data for mock mode
└── proxy.ts                 # Next.js 16 Edge optimistic route guard (skips the asset folders and files its matcher names)
```

### Strict Import Rules
- `src/contracts/` -> NEVER import from `lib`, `components`, `features`, `mocks`, or `app`.
- `src/lib/` & `src/components/` -> NEVER import from `features` or `app`.
- `src/features/<A>/` -> NEVER import from `app`, and NEVER reach into internal files of `src/features/<B>/` (only import via `@/features/<B>`). ESLint checks all of these (`src/lib/__tests__/eslint-boundaries.test.ts` checks ESLint). The one exception: a public page (`public-viewer`, `portfolio`) imports the single file it needs, because the barrel of `cv-workbench` would pull in the whole editor and React Aria.
- What two features need goes to `src/lib/` (logic) or `src/components/` (UI), not into one of them.
- Keep files focused (<350–400 lines): extract pure state machines (`*-reducer.ts`), generic collection helpers, and sub-components rather than creating 800+ line God Hooks/Components. A few older files are longer (`pdf-sections.tsx`, `use-cv-builder.ts` (the forms' actions are in `lib/cv-entry-actions.ts`), `normalize-cv.ts`, the template and preset tables): put new logic in a file beside them.

### Where things go

| You add | Put it in |
|---|---|
| A page | A thin `page.tsx` in the route group of `src/app/` that has the right shell: `(workspace)` with navigation, `(workbench)` for the two editors, `(editorial)` for public pages, `(auth)`. It sets the metadata and renders one view from a feature. |
| A rule, calculation or text format | A pure `.ts` file in the feature's `lib/`, with a test |
| State of a screen | A hook in the feature's `hooks/` that calls those files |
| A control two screens use | `src/components/<name>/`, see section 2 |
| A shape that is stored or sent | A Zod schema in `src/contracts/`. After a change of the CV or letter content, or of the list of templates, run `node scripts/export-schemas.mjs` and commit the schemas it writes here and in `backend/`: CI compares them. |

Look for a helper before writing one: `cx`, `downloadFile`, `toFileSlug`, `relativeDate`, `formatLocalizedDate`, `useIsCompactLayout` (below 900px), `useDismiss`, `useShallowQueryParam`, `isSignedOut`.

## 2. Design System & React 19 Rules

The UI is Material 3 Expressive, styled with CSS Modules (`*.module.css`) and global CSS in `src/styles/`. No Tailwind, no CSS-in-JS. Light is the default theme (`src/lib/theme-bootstrap.ts`); `data-theme` on `<html>` and `useTheme()` switch it. The UI font is Google Sans Flex and code is JetBrains Mono (`src/app/layout.tsx`); icons are lucide-react.

### Tokens

| Layer | Names | Defined in |
|---|---|---|
| Reference palettes and colour roles | `--md-ref-palette-*`, `--md-sys-color-*` | `src/styles/tokens.generated.css` (generated, never edit) |
| Other system tokens: type, shape, elevation, state, motion, z-index, focus ring | `--md-sys-*` | `src/styles/tokens.css` |
| Component tokens | `--button-*` and the like | top of the root class in the component's CSS Module; variants override only these |

- To change a colour, edit a seed or role in `scripts/design-tokens/palette.mjs`, then run `npm run tokens`.
- Everything else in `src/styles/` is the reset (`globals.css`), the status roles (`status.css`) and reduced motion (`motion.css`). There are no global utility classes: layout and looks live in CSS Modules. `globals.css` gives a bare `h1`–`h6` a large size, so set the type of a heading in its module.
- A CV sheet and its thumbnails look the same in both themes: use the paper tokens `--ezcv-paper`, `--ezcv-paper-ink`, `--ezcv-paper-muted`, `--ezcv-paper-rule`, `--ezcv-paper-placeholder`.
- `@material/material-color-utilities` is pinned to exactly `0.3.0`: the ESM build of 0.4.0 has extensionless relative imports that plain Node cannot resolve.

### Status colours

- Roles: `success`, `warning`, `attention`, `neutral`, `letter`, `info`, `progress`, `closed`. Get one from `src/lib/status-role.ts` (`atsScoreStatus`, `jobStageStatus`).
- Set `data-status="<role>"` and style with `--status-container`, `--on-status-container`, `--status-accent`, `--on-status-accent` (`src/styles/status.css`). `Card`, `CardLink`, `CardButton`, `Chip` and `Badge` take a `status` prop.
- Always put a label or icon next to the colour. `error` red is only for real failures and invalid or destructive actions, never for a low score or a rejection. Selected state never rests on hue alone either.

### Components

Use a component from `src/components/` before styling a control by hand. The catalog at `/dev/ui` (`src/app/dev/ui/`, 404 in production) shows the Material 3 components, not everything in `src/components/`; **add every new component there**.

- One folder per component, with an `index.ts` that exports it and its prop types. Import from the folder (`@/components/button`); there is no barrel for all of them, because it would pull React Aria into light pages.
- The new interactive components wrap React Aria Components. Start the file with `'use client'` and import by subpath (`react-aria-components/Button`).
- The public pages (home, `/templates`, `/pricing`, `/blog`, a shared CV) are light: what they import statically must not reach React Aria. The list is `LIGHT` in `src/components/__tests__/react-aria-boundary.test.ts`; add the entry file of a new public page to it. What needs React Aria there (a dialog, a password form) is loaded with `import()` when it is asked for.
- These load no React Aria, and must stay that way: `LinkButton`, `Card`, `CardLink`, `Divider`, `Badge`, `Avatar`, `Shape`, `LogoMark`, `TopAppBar`, `NavigationRail`, `NavigationBar`, `PageHeader`, `Skeleton`, `NativeButton`, `NativeIconButton`, `LanguageSwitcher`, `EditorShell` (with `EditorTopBar` and `SaveStatus`), the mascot with its boxes (`components/mascot`) and the snackbar region. So the React Aria variant of one gets its own folder (`card-button` beside `card`; `button` beside `link-button` and `native-button`; `icon-button` beside `native-icon-button`). On a light page a plain action is a `NativeButton` or `NativeIconButton`, and the language menu is `LanguageSwitcher`; elsewhere the language is a `radio-group` entry of a `MenuButton`, as in the account menu. No `package.json` inside component folders.
- A component that wraps one React Aria element extends its props; a composite one (`Dialog`, `Sheet`, `MenuButton`, `Popover`, `Tooltip`, `RichTooltip`, `InputChip`, `SegmentedButton`, `TabList`) declares its own. Take `className?: string`, no function forms, and no `style` (of the Material 3 components only `Shape`, `Card` and `Skeleton` accept it).
- Names: `variant`, `size: 's' | 'm' | 'l'`, `icon`; events and state keep React Aria's names (`onPress`, `isDisabled`, `isSelected`, `onSelectionChange`). Items of `SegmentedButton`, `TabList` and `Select` take `isDisabled`, and so does `SegmentedButton` as a whole.
- A React Aria wrapper takes `ref`, typed for the element it renders; `TextField` also takes `inputRef` for its input or textarea. (`MenuButton`, `Popover` and `Tooltip` render no element of their own: put the `ref` on the trigger.) List a new one in `src/components/__tests__/ref-props.typecheck.ts`.
- UI strings come from props. An icon-only control takes a required label.
- Style state with `data-hovered`, `data-pressed`, `data-focus-visible`, `data-selected`, `data-disabled`, `data-invalid`. State layer: `color-mix(in srgb, <container>, <content> var(--md-sys-state-hover-opacity))`.
- Touch targets are at least 48×48 CSS px on `(pointer: coarse)`; keep borders and focus visible in `(forced-colors: active)`; respect `prefers-reduced-motion`.
- Text must not clip in any of the six locales: no fixed heights on text that can wrap.
- CSS Modules hashes animation names, so define `@keyframes` in the module that uses them.
- `errorMessage` makes `TextField`, `Select`, `Checkbox` and `RadioGroup` invalid and shows why (`Switch` has none). They and `Switch` default to `validationBehavior="aria"`: `isRequired` is announced, not enforced. The caller validates.
- `MenuButton` and `Popover` take the whole button element as `trigger`; `MenuButton`'s `aria-label` names the menu. Its `header` is not read out, so the `aria-label` says the same.
- A `NavigationRail` or `NavigationBar` item is a link (`href`, `aria-current="page"` when active) or a button (`onPress`). A button without `hasPopup` or `isExpanded` switches a mode (`aria-pressed`); with them it opens something and is marked `aria-current="true"` when active.
- A workspace page starts with `PageHeader` (its `h1`, count and actions) and adds no outer padding: `WorkspaceShell` owns that and puts the account menu in the header on phones. For a row that runs to the screen's edge use the shell's `--workspace-padding-inline` (and `--workspace-padding-block`); to float a button above the phone's bottom bar use `--workspace-bar-height`, which includes the safe area and is `0px` where there is no bar.
- The CV builder and the cover letter builder share `EditorShell`: the modes (a rail, below 900px a bottom bar), the panel, the preview and the splitter between them, which it remembers under `splitStorageKey`. It fills its parent's height, and only the panel and the preview scroll. Its `topBar` is an `EditorTopBar` with a `SaveStatus`. What stands in the corner of the panel is its `panelCorner`, above what the preview puts on its page.
- In the CV builder's section forms use `FormField`, `FormSelect` (`form-field.tsx`) and `TagInput` (`tag-input.tsx`) from `src/features/cv-workbench/components/editor/`, not `TextField` and `Select` directly: each key press renders the whole form again, and these render only when what they show has changed. The `items` of a `FormSelect` must be the same array from render to render.
- Dialogs: use `Dialog`, `AlertDialog` or, on small screens, `Sheet`. With `closesOnBack` the browser's Back closes a dialog instead of leaving the page. A dialog with fields asks with `DiscardDialog` before Back, X or Escape drops what was typed.
- Snackbars: call `snackbars.add({ text, closeLabel, … })` from `@/components/snackbar`. The region is already mounted in the layout. `onDismiss` runs when the message goes away without its action (timeout or close button), for work that Undo can still stop.

### Guard tests (part of `npm test`, in `src/styles/__tests__/`, `src/components/__tests__/` and `src/i18n/__tests__/`)

| Failure | What to do |
|---|---|
| Colour written by hand in `.css`, `.ts` or `.tsx`: hex, `rgb()`/`hsl()`/`hwb()`/`lab()`/`lch()`/`oklab()`/`oklch()` or a CSS named colour (`no-literal-colors`) | Use a token. Extend the `ALLOWED` list only for document or artwork colours, with a reason. |
| `backdrop-filter` or `prism-` (`no-literal-colors`) | Remove the effect; `ALLOWED` does not cover this check. |
| The old design is back: `btn btn--*`, `badge badge--*`, `tag--*`, bridge tokens (`--bg-*`, `--text-*`, `--border-*`, `--p-*`, `--signal-*`, `--interactive-*`, `--focus-*`) or a deleted component (`no-literal-colors`) | Use `--md-sys-*` tokens and `src/components/`: `Tabs` or `SegmentedButton` for `PillTabs`, `RichTooltip` or `Tooltip` for `InfoTooltip`, `Card` for `CrosshairCard`, `Badge` for `TelemetryBadge`. |
| Undefined CSS variable (`css-variables`) | Fix the name or define it. `RUNTIME_DEFINED` is only for variables set at run time. |
| A CSS module defines a custom property nothing reads (`css-variables`) | Usually a misspelled override. Fix the name or delete it. |
| Committed file differs from the generator (`tokens-generated`) | Run `npm run tokens` and commit the result; do not hand-edit. |
| A required surface or accent pair is not listed (`tokens-generated`) | Put it back in `CONTRAST_PAIRS`. |
| Contrast below WCAG AA, hover, focus and press layers included, or an on-colour role without a pair (`tokens-generated`) | Change the tone in `ROLES` or add the pair to `CONTRAST_PAIRS`, then `npm run tokens`. Do not lower the threshold. |
| Primary loses the seed's hue or vividness, or `attention` looks like `warning`/`error` (`tokens-generated`) | Revisit the seed or tone you changed. |
| A light component or page reaches React Aria (`react-aria-boundary`) | Move the React Aria part to its own folder, or import it with `import()`. |
| A message nothing reads, or a key that no message has (`message-keys`) | Delete the message in all six locales, or fix the key. A key built from a plain `string` goes into `BY_HAND`, with the file that reads it. |
| The locales differ in keys or placeholders, or a message is empty (`i18n-parity`) | Bring all six in line. |

### React 19

- **React 19 Compiler / Hook Hygiene**:
  - NEVER declare subcomponents inside another component's render body (`react-hooks/static-components`).
  - Avoid synchronous `setState` directly inside `useEffect` bodies (`react-hooks/set-state-in-effect`).
  - Mount heavy subtrees on demand instead of running them offscreen during normal editing.

## 3. PDF Engine (`@formepdf` WASM + `pdfjs-dist`)

- **Drawing runs in a worker**: `forme-client.ts` serializes the React tree in the page, `pdf-worker-client.ts` queues it, `pdf.worker.ts` runs `render-job.ts`. Without a worker the page runs the same `render-job.ts`. Nothing of the page (`window`, React) may be used in `render-job.ts`, and font addresses need the page's origin.
- **A design value that is not stored is the template's own.** Change a design with `changedDesign` or `pinDesign` (`design-values.ts`), never with fixed numbers.
- **100% Client-Side PDF**: Resume & Cover Letter PDFs are compiled in-browser via `src/lib/pdf-engine/` (`@formepdf/core/worker` + `PDF_ENGINE_PATH` of `src/lib/static-files.ts` + cached `/fonts/*.ttf` data URIs) and previewed via `<PdfLiveCanvas>` (`pdfjs-dist` `/pdf.worker.min.mjs`).
- **Canvas Memory Safety**: Render PDF pages asynchronously via `canvas.toBlob` + `URL.createObjectURL` and ALWAYS `URL.revokeObjectURL` previous bitmaps on frame swap and unmount (never block the main thread with synchronous `toDataURL` Base64 strings).
- **CSP is nonce-based and built per request** in `src/proxy.ts` via `buildCsp()` (`src/lib/security/csp.ts`); `next.config.ts` sets only the headers that are the same everywhere, for files the proxy skips. The proxy generates a nonce, sets it on the request headers (`x-nonce` and `Content-Security-Policy`, so Next.js stamps its own framework scripts) and on the response CSP. `script-src` is `'self' 'nonce-...' 'strict-dynamic' 'wasm-unsafe-eval'`, plus `'unsafe-eval'` in development only. Never enable `'unsafe-eval'` in production, and keep `'wasm-unsafe-eval'`, `worker-src 'self' blob:` and `blob: data:` in `connect-src` (PDF engine).
- **Adding an inline script**: a plain `<script>` without the nonce is blocked. Read the nonce server-side with `(await headers()).get('x-nonce')` and pass `nonce={nonce}` to the tag or to `next/script`. This makes the route dynamic (not statically cached), so avoid it on pages that should stay static. Prefer a bundled module over an inline script.
- **Adding a third-party origin**: the Go API is same-origin (`/api/v1`), so `connect-src 'self'` already covers it. For any other fetch/XHR/WebSocket origin, pass it in `connectOrigins` in `proxy.ts`; for images `img-src` already allows `https:`; fonts and styles come from the site itself; another origin needs an edit in `csp.ts`. Do not add `'unsafe-inline'` to `script-src`; add a test in `src/lib/security/__tests__` for any `csp.ts` change.

### What a PDF contains

- Every PDF of a CV carries its own data, so that EzCV can open it again. `shown-cv.ts` writes that data field by field from what is on the pages. Whoever gets the file can read it, so nothing hidden, internal or switched off may get in; `pdf-privacy.test.ts` checks this. A new field that is printed is added there by hand. A public link follows the same rule on the server (`SharedView` in `backend/internal/modules/document/domain/shared_view.go`): what can be hidden here must be left out there too.
- `shownEntries()` (`src/lib/cv-entries.ts`) decides which entries count. The pages, the exports and the score use it, and `contentForAi` follows the same rules: do not filter `hidden` or empty entries yourself.
- The browser and `server-pdf-renderer.server.ts` draw the same document component. Change the look there, not in one of the two.
- The language of the document (`documentLanguage`) is not the language of the website. Labels on the page come from `cv-pdf-labels.ts` and `pdf-labels.ts`, never from the website's messages.

### Templates

A template is an entry in the catalog (`cv-workbench/lib/templates.ts`, photo templates in `templates-photo.ts`) and a spec under the same id in `pdf-engine/template-specs.ts` (`template-specs-photo.ts`). To stop offering one, move its name to `templates-retired.ts` and keep its spec: CVs that have it are still drawn. `npm run render:templates -- --ids <id> --out <dir>` makes its picture. Templates that applicant tracking systems read well come first everywhere and photo templates last; no template is labelled as being for one country.

## 4. Data Fetching, Auth & Security

- **Server Secrets**: Centralize server env access in `src/lib/env.server.ts` guarded by `import 'server-only'`. Never silently fall back to mock authentication in production (`ALLOW_OFFLINE_MOCK_AUTH` is dev-only opt-in).
- **Safe Redirects**: Always sanitize user-supplied `redirectTo` query params through `sanitizeInternalRedirect()` before calling `redirect()`.
- **Unified Client Networking**: Route client API calls through `apiClient` (`src/lib/api-client.ts`) so timeouts, `ApiError` normalization, and deduplicated silent `401` token refresh (`/api/auth/refresh`) apply uniformly. Check `hasActiveClientSession()` in local-first repositories (`src/lib/workspace/*`) to avoid futile `401` requests in Guest mode.

## 5. A Person's Work: Storage, Saving, Content

EzCV works without an account and without a connection. The rule above all others: **what somebody typed is never lost, never shown to somebody else, and never changed without a word.**

- **Documents and applications**: components read and change them through `@/lib/workspace-store`, not with `apiClient` or `localStorage`. The repositories decide between the server and this browser, keep edits that were not sent, and send them later. The header of `documents-repo.ts` says which file does what. What the mascot remembers (`MASCOT_KEY`, `lib/mascot/`) is no document: it stays in this browser and goes when somebody signs out.
- **Browser storage**: a value that belongs to a person goes through `readScopedJson` / `writeScopedJson` with a key in `WORKSPACE_KEYS`, or `documentScopedKey` for one per document. That keeps guests and accounts apart and uses the tab's storage on a shared computer. Storage can be full or blocked: a write returns `false`, and the person has to hear about it.
- **Long-lived work** (an open editor, a request that can answer late) takes a `createWorkOwner()` when it starts and asks `access()` before it writes: the session can end or change in between.
- **Ids can change**: a document made without a connection gets a new id from the server. Use `resolveMigratedDocumentId`.
- **A conflict is a question to the person**, not a reason to overwrite. Saves send the version they are based on.
- **Reading stored content**: go through `toCvDetail` / `toCoverLetterDetail`, which fill in what is missing (`complete-content.ts`). Answers of the server pass `answers.ts`, which asks only for what the app cannot do without. Never validate a stored document so strictly that it cannot be opened: a half-typed email is normal.
- **No invented content**: a new entry is empty (`cv-workbench/lib/new-entry.ts`), examples are placeholders, and text from the built-in rules is marked as a model with gaps for figures (`example-figures.ts`). Never store sample data as the person's own.
- **AI**: a proposal is shown and applied only when the person accepts it, and can be undone. Send content through `contentForAi`, which leaves out hidden and empty entries. An API key stays in memory (`byok-key-store.ts`) and is never stored or logged.
- **Import** (`src/lib/cv-import/`): no word of the file may disappear without the review step saying so, and nothing is made up. When in doubt keep a line as text. For a new layout add a test with the text, or for a PDF with positioned items (`pdf-layout.test.ts`).

### A new field or section of a CV touches

1. `contracts/cv.contract.ts`, then `node scripts/export-schemas.mjs`
2. `lib/workspace/complete-content.ts` (missing in old documents) and `lib/cv-entries.ts` (when an entry counts)
3. Editor: `components/editor/` (`section-meta.tsx`, a form), `lib/new-entry.ts`, `lib/cv-history-reducer.ts`, `lib/entry-rows.ts`, `lib/inline-field-binding.ts` in `features/cv-workbench/`
4. Pages: `lib/pdf-engine/` (`pdf-sections.tsx`, `shown-cv.ts`, `pdf-labels.ts`) and `lib/cv-pdf-labels.ts`
5. `lib/resume-presets.ts` (order and headings), `cv-workbench/lib/export-document.ts` (Word, Markdown, text) and `lib/cv-import/`
6. Messages in all six locales

## 6. Words

- Every text a person sees comes from `src/i18n/messages/<locale>/`: `common`, `editorial` (public pages), `workbench` (editors) or `workspace`. Add a key to all six locales in the same change. A route group loads only the files its `ScopedIntlProvider` names, plus `common`.
- Vietnamese is the default. Write the way a helpful person speaks: short, plain, no jargon. A message about a problem says what happened to the person's work and what they can do now.
- Dates and numbers follow the locale (`formatLocalizedDate`). Code, comments and commits are in English.
- Comments say why, not what. A file with a role of its own starts with a short description of it.

## 7. Tests

- `npm test` runs `src/**/__tests__/*.test.ts` with Node's own test runner, without a DOM and without rendering components. So keep logic in plain `.ts` files. Write the failing test first.
- Node does not know `@/` or paths without an extension. In a file that tests import directly, import values with a relative path and `.ts`; `import type` may use `@/`. For code that uses `@/`, call `resolveSourceImports()` from `lib/workspace/__tests__/stub-browser.ts` first and then `await import(…)`. `stubBrowser` and `stub-server.ts` play the browser and the server.
- For a PDF import `lib/pdf-engine/__tests__/load-tsx.mjs` first; `pdf-contents.ts` reads what was drawn.
- Look at a changed screen in the browser: light and dark, 1440px and 390px, with the keyboard, with a long text.
- A development server sends its own requests, sign-in as a guest included, to `localhost:8080` unless `BACKEND_ORIGIN` names another backend; `BACKEND_REWRITE_ORIGIN` does the same for the requests of the browser. To try things without touching real data point both at an address where nothing listens, such as `http://127.0.0.1:9`: the app then works as for a guest without a connection.

## 8. Mandatory Verification Before Completion

```bash
cd frontend
npm run lint
npm run typecheck
npm test
npm run build   # after changes to routes, fonts, next.config.ts or proxy.ts
```
If the app is running in Docker (`localhost:3000`), rebuild the container (`docker compose up --build -d frontend`) so changes take effect immediately.
