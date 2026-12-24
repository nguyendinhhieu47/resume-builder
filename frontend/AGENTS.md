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
├── lib/                     # Core infrastructure (api-client, env.server, auth, pdf-engine, workspace/*)
├── features/<slice>/        # Domain slices (cv-workbench, cover-letter, dashboard, job-tracker, public-viewer, auth)
│   ├── components/          # Feature-scoped React components & CSS Modules
│   ├── hooks/               # Feature state hooks composing pure reducers/mutators
│   ├── lib/                 # Pure domain calculators, reducers, mutators, and __tests__/
│   └── index.ts             # Public barrel (cross-feature imports MUST go through index.ts)
├── styles/                  # Design tokens + global CSS (see section 2)
├── i18n/                    # next-intl dictionaries (vi / en / zh-CN / zh-TW / ja / ko)
└── proxy.ts                 # Next.js 16 Edge optimistic route guard (excludes /api, fonts, .wasm, .mjs)
```

### Strict Import Rules
- `src/contracts/` -> NEVER import from `lib`, `components`, `features`, `mocks`, or `app`.
- `src/lib/` & `src/components/` -> NEVER import from `features` or `app`.
- `src/features/<A>/` -> NEVER import from `app`, and NEVER reach into internal files of `src/features/<B>/` (only import via `@/features/<B>`).
- Keep files focused (<350–400 lines): extract pure state machines (`*-reducer.ts`), generic collection helpers, and sub-components rather than creating 800+ line God Hooks/Components.

## 2. Design System & React 19 Rules

The UI is Material 3 Expressive, styled with CSS Modules (`*.module.css`) and global CSS in `src/styles/`. No Tailwind, no CSS-in-JS. Light is the default theme (`src/lib/theme-bootstrap.ts`); `data-theme` on `<html>` and `useTheme()` switch it. The UI font is Google Sans Flex and code is JetBrains Mono (`src/app/layout.tsx`); icons are lucide-react.

### Tokens

| Layer | Names | Defined in |
|---|---|---|
| Reference palettes and colour roles | `--md-ref-palette-*`, `--md-sys-color-*` | `src/styles/tokens.generated.css` (generated, never edit) |
| Other system tokens: type, shape, elevation, state, motion, z-index, focus ring | `--md-sys-*` | `src/styles/tokens.css` |
| Component tokens | `--button-*` and the like | top of the root class in the component's CSS Module; variants override only these |

- To change a colour, edit a seed or role in `scripts/design-tokens/palette.mjs`, then run `npm run tokens`.
- `src/styles/legacy-bridge.css` (`--bg-*`, `--text-*`, `--border-*`, `--p-*`, `--signal-*`, `--interactive-*`, `--border-glow`, `--focus-ring`) exists for un-migrated screens only. New and migrated code uses `--md-sys-*`. There `--p-font-mono` is the UI font on purpose; real code uses `--md-sys-typescale-font-code`.
- A CV sheet and its thumbnails look the same in both themes: use the paper tokens `--ezcv-paper`, `--ezcv-paper-ink`, `--ezcv-paper-muted`, `--ezcv-paper-rule`, `--ezcv-paper-placeholder`.
- `@material/material-color-utilities` is pinned to exactly `0.3.0`: the ESM build of 0.4.0 has extensionless relative imports that plain Node cannot resolve.

### Status colours

- Roles: `success`, `warning`, `attention`, `neutral`, `letter`, `info`, `progress`, `closed`. Get one from `src/lib/status-role.ts` (`atsScoreStatus`, `jobStageStatus`); `statusAccentVar` gives its accent colour.
- Set `data-status="<role>"` and style with `--status-container`, `--on-status-container`, `--status-accent`, `--on-status-accent` (`src/styles/status.css`). `Card`, `CardLink`, `CardButton`, `Chip` and `Badge` take a `status` prop.
- Always put a label or icon next to the colour. `error` red is only for real failures and invalid or destructive actions, never for a low score or a rejection. Selected state never rests on hue alone either.

### Components

Use a component from `src/components/` before styling a control by hand. The catalog at `/dev/ui` (`src/app/dev/ui/`, 404 in production) shows the Material 3 components, not everything in `src/components/`; **add every new component there**.

- One folder per component, with an `index.ts` that exports it and its prop types. Import from the folder (`@/components/button`). Do not add it to `src/components/index.ts`: light pages import that barrel, and it would pull React Aria into them.
- The new interactive components wrap React Aria Components. Start the file with `'use client'` and import by subpath (`react-aria-components/Button`).
- These load no React Aria, and must stay that way: `LinkButton`, `Card`, `CardLink`, `Divider`, `Badge`, `Avatar`, `Shape`, `TopAppBar`, `NavigationRail`, `NavigationBar`, `PageHeader`, `Skeleton`, `NativeButton`, `NativeIconButton`, `LanguageSwitcher`, `EditorShell` (with `EditorTopBar` and `SaveStatus`) and the snackbar region. So the React Aria variant of one gets its own folder (`card-button` beside `card`; `button` beside `link-button` and `native-button`; `icon-button` beside `native-icon-button`). On a light page a plain action is a `NativeButton` or `NativeIconButton`, and the language menu is `LanguageSwitcher`; elsewhere the language is a `radio-group` entry of a `MenuButton`, as in the account menu. No `package.json` inside component folders.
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
- Snackbars: call `snackbars.add({ text, closeLabel, … })` from `@/components/snackbar`. The region is already mounted in the layout. `onDismiss` runs when the message goes away without its action (timeout or close button), for work that Undo can still stop.

Older components still on the bridge tokens. Do not use them in new or migrated screens:

| Older | Use instead |
|---|---|
| `PillTabs` | `Tabs` when it switches panels, `SegmentedButton` when it picks a filter or view |
| `InfoTooltip` | `RichTooltip` for an explanation, `Tooltip` for a control's short description |
| `CrosshairCard` | `Card` |
| `TelemetryBadge` | `Badge` |

### Guard tests (part of `npm test`, in `src/styles/__tests__/` and `src/components/__tests__/`)

| Failure | What to do |
|---|---|
| Colour written by hand in `.css`, `.ts` or `.tsx`: hex, `rgb()`/`hsl()`/`hwb()`/`lab()`/`lch()`/`oklab()`/`oklch()` or a CSS named colour (`no-literal-colors`) | Use a token. Extend the `ALLOWED` list only for document or artwork colours, with a reason. |
| `backdrop-filter` or `prism-` (`no-literal-colors`) | Remove the effect; `ALLOWED` does not cover this check. |
| Undefined CSS variable (`css-variables`) | Fix the name or define it. `RUNTIME_DEFINED` is only for variables set at run time. |
| A CSS module defines a custom property nothing reads (`css-variables`) | Usually a misspelled override. Fix the name or delete it. |
| Committed file differs from the generator (`tokens-generated`) | Run `npm run tokens` and commit the result; do not hand-edit. |
| A required surface or accent pair is not listed (`tokens-generated`) | Put it back in `CONTRAST_PAIRS`. |
| Contrast below WCAG AA, hover, focus and press layers included, or an on-colour role without a pair (`tokens-generated`) | Change the tone in `ROLES` or add the pair to `CONTRAST_PAIRS`, then `npm run tokens`. Do not lower the threshold. |
| Primary loses the seed's hue or vividness, or `attention` looks like `warning`/`error` (`tokens-generated`) | Revisit the seed or tone you changed. |
| Footer colours differ (`tokens-generated`) | Copy the new hex values into `src/components/ui/shutter-glyph-footer.tsx`. |
| A light component or the barrel reaches React Aria (`react-aria-boundary`) | Move the React Aria part to its own folder, or import it with `import()`. |

### React 19

- **React 19 Compiler / Hook Hygiene**:
  - NEVER declare subcomponents inside another component's render body (`react-hooks/static-components`).
  - Avoid synchronous `setState` directly inside `useEffect` bodies (`react-hooks/set-state-in-effect`).
  - Isolate heavy DOM layout/measurement subtrees (such as `<XrayDomCanvas>`) so they mount strictly on-demand instead of running offscreen during normal editing.

## 3. PDF Engine (`@formepdf` WASM + `pdfjs-dist`)

- **100% Client-Side PDF**: Resume & Cover Letter PDFs are compiled in-browser via `src/lib/pdf-engine/` (`@formepdf/core/worker` + `/forme_bg.wasm` + cached `/fonts/*.ttf` data URIs) and previewed via `<PdfLiveCanvas>` (`pdfjs-dist` `/pdf.worker.min.mjs`).
- **Canvas Memory Safety**: Render PDF pages asynchronously via `canvas.toBlob` + `URL.createObjectURL` and ALWAYS `URL.revokeObjectURL` previous bitmaps on frame swap and unmount (never block the main thread with synchronous `toDataURL` Base64 strings).
- **CSP is nonce-based and built per request** in `src/proxy.ts` via `buildCsp()` (`src/lib/security/csp.ts`); `next.config.ts` no longer sets it. The proxy generates a nonce, sets it on the request headers (`x-nonce` and `Content-Security-Policy`, so Next.js stamps its own framework scripts) and on the response CSP. `script-src` is `'self' 'nonce-...' 'strict-dynamic' 'wasm-unsafe-eval'`, plus `'unsafe-eval'` in development only. Never enable `'unsafe-eval'` in production, and keep `'wasm-unsafe-eval'`, `worker-src 'self' blob:` and `blob: data:` in `connect-src` (PDF engine).
- **Adding an inline script**: a plain `<script>` without the nonce is blocked. Read the nonce server-side with `(await headers()).get('x-nonce')` and pass `nonce={nonce}` to the tag or to `next/script`. This makes the route dynamic (not statically cached), so avoid it on pages that should stay static. Prefer a bundled module over an inline script.
- **Adding a third-party origin**: the Go API is same-origin (`/api/v1`), so `connect-src 'self'` already covers it. For any other fetch/XHR/WebSocket origin, pass it in `connectOrigins` in `proxy.ts`; for images `img-src` already allows `https:`; fonts and styles are limited to `fonts.googleapis.com` / `fonts.gstatic.com` and need an edit in `csp.ts` for anything else. Do not add `'unsafe-inline'` to `script-src`; add a test in `src/lib/security/__tests__` for any `csp.ts` change.

## 4. Data Fetching, Auth & Security

- **Server Secrets**: Centralize server env access in `src/lib/env.server.ts` guarded by `import 'server-only'`. Never silently fall back to mock authentication in production (`ALLOW_OFFLINE_MOCK_AUTH` is dev-only opt-in).
- **Safe Redirects**: Always sanitize user-supplied `redirectTo` query params through `sanitizeInternalRedirect()` before calling `redirect()`.
- **Unified Client Networking**: Route client API calls through `apiClient` (`src/lib/api-client.ts`) so timeouts, `ApiError` normalization, and deduplicated silent `401` token refresh (`/api/auth/refresh`) apply uniformly. Check `hasActiveClientSession()` in local-first repositories (`src/lib/workspace/*`) to avoid futile `401` requests in Guest mode.

## 5. Mandatory Verification Before Completion

```bash
cd frontend
npm run lint
npm run typecheck
npm test
```
If the app is running in Docker (`localhost:3000`), rebuild the container (`docker compose up --build -d frontend`) so changes take effect immediately.
