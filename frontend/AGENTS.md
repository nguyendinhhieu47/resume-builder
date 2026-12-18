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
├── components/              # Domain-agnostic UI primitives (pill-tabs, pdf-live-canvas, header, footer)
├── lib/                     # Core infrastructure (api-client, env.server, auth, pdf-engine, workspace/*)
├── features/<slice>/        # Domain slices (cv-workbench, cover-letter, dashboard, job-tracker, public-viewer, auth)
│   ├── components/          # Feature-scoped React components & CSS Modules
│   ├── hooks/               # Feature state hooks composing pure reducers/mutators
│   ├── lib/                 # Pure domain calculators, reducers, mutators, and __tests__/
│   └── index.ts             # Public barrel (cross-feature imports MUST go through index.ts)
├── i18n/                    # next-intl dictionaries (en / vi)
└── proxy.ts                 # Next.js 16 Edge optimistic route guard (excludes /api, fonts, .wasm, .mjs)
```

### Strict Import Rules
- `src/contracts/` -> NEVER import from `lib`, `components`, `features`, `mocks`, or `app`.
- `src/lib/` & `src/components/` -> NEVER import from `features` or `app`.
- `src/features/<A>/` -> NEVER import from `app`, and NEVER reach into internal files of `src/features/<B>/` (only import via `@/features/<B>`).
- Keep files focused (<350–400 lines): extract pure state machines (`*-reducer.ts`), generic collection helpers, and sub-components rather than creating 800+ line God Hooks/Components.

## 2. Design System & React 19 Rules

- **Monochrome Aesthetic**: Monochrome Black & White at rest (`#08080A` obsidian dark / `#FAFAFA` light) using CSS Modules (`*.module.css`) + semantic tokens from `src/styles/tokens.css`, with selective subtle prismatic rainbow rim (`.prism-rim`) on signature CTAs/cards and crisp border-glow on hover/focus — no vertical hover lift (`translateY`), subtle `:active` press scale (`0.985`).
- **Pill Buttons**: Interactive buttons and mode toggles use pill radius (`border-radius: 9999px` / `var(--p-radius-full)`).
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
