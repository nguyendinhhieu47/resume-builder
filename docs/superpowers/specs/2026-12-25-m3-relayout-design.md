# Material 3 Expressive relayout (UI redesign, parts 1–6) — design

Date: 2026-12-25 · Status: mockups for all six parts approved by the owner on 2026-12-25

## Intent

Part 0 gave EzCV its design system and a reskin. Parts 1–6 change the layout of every screen so the
site feels friendly and Google-like: big titles, tonal colour that says what needs doing, one obvious
next step, the same frame everywhere. The owner approved the mockup of all six parts in one go and
asked for them to be built one after the other, with independent parts built in parallel.

Visual authority: `assets/2026-12-25-m3-relayout-mockup.html` (six tabs, desktop and phone, light and
dark toggle). This document says what the mockup cannot show. The foundation design
(`2026-12-24-m3-expressive-foundation-design.md`) and `frontend/AGENTS.md` still bind.

## Goals

- Every screen matches the approved mockup in layout, colour meaning and hierarchy, light and dark.
- No function that exists today is lost. Where a control moves, it stays reachable at every width.
- The feedback gaps found in the audit are closed: silent failures, deletes without undo, dialogs that
  ignore Escape, English strings in translated screens.
- Screens are built from the part 0 components; files stay focused (under about 400 lines).

## Non-goals

- No backend, API, database or PDF engine change. Exported PDFs stay identical.
- No forgot-password, social login or other new account features.

## Anti-goals

- A pretty screen that hides a feature people used.
- Promises the code does not compute, such as "reach 90" or a made-up score.
- Colour as the only sign of a state.

## Approaches

1. **Part by part, each replacing the old screen (chosen).** The site always works; for a while new and
   old screens sit side by side on the branch.
2. All six behind a hidden switch. No mixed state, but two copies of the UI to maintain.

## Shared frame

- **Workspace** (≥ 640px): 96px rail with logo, Tài liệu, Kho mẫu, Ứng tuyển, AI Agents, then Thùng rác
  and the avatar at the bottom. Below 640px: bottom bar with Tài liệu, Kho mẫu, Ứng tuyển, Thêm; the
  avatar sits in the page header. "Thêm" opens a sheet with AI Agents and Thùng rác.
- **Avatar menu, the same at every width:** who is signed in or "Chế độ khách"; sign in / save account;
  language; dark theme; Máy dùng chung (guest); Về trang chủ; Xóa phiên khách (guest, confirmed in a
  dialog) or Đăng xuất.
- **Page header:** one component with a large title, an optional count, and actions. The document page
  is called "Tài liệu" in the title, the navigation and the browser tab.
- **Editor frame** (CV builder and cover letter, ≥ 900px): rail with a back button and the modes, a top
  bar with title, save status and actions, a work panel and the preview. Below 900px: one pane at a
  time, compact top bar, bottom bar with the modes.

## Part 1. Dashboard

- Header actions: Nhập CV, Thư xin việc, Tạo CV mới. Tools: search, filter with counts, grid/list
  (remembered). In the trash the create actions and the filter are hidden and the title is "Thùng rác".
- Two cards on top (all documents view only):
  - **Next step**, from the résumés: count ready (score ≥ 85) and needing work (scored < 85); the button
    opens the one closest to ready. If none needs work, it offers to score the newest unscored one; if
    all are ready, it leads to the job tracker.
  - **Applications**, count interviewing and with an offer; hidden when there are no applications.
- Document card: status colour and score badge ("Chưa chấm" when there is no score, "Thư" for a letter),
  title, type and visibility, relative date, preview peeking from the bottom, ⋯ menu with every current
  action. New documents start unscored instead of a made-up 80.
- Moving to trash, duplicating, renaming, restoring and creating report success or failure in a
  snackbar; moving to trash offers Hoàn tác.
- Dialogs (new CV, import, rename, share) use the design system `Dialog`: Escape, focus trap, inline
  errors. Saving a share password no longer switches a private document to public.

## Part 2. Job tracker

- Board: one coloured column per stage with its count in the header; stat cards go away. Từ chối is
  collapsed to a slim column and opens on press (remembered). The list view stays (`?view=`).
- Pressing a card opens its details: stage chips, attached CV and letter (openable), job link, salary,
  notes, Sửa, Xóa. ≥ 1200px it is a panel beside the board; below, a sheet.
- Drag and drop stays; stage chips are the keyboard and touch way to do the same.
- Delete is immediate with Hoàn tác; the server delete runs when the snackbar goes away or the page is
  left, so undo restores the very same record. CSV import and export live in the ⋯ menu; import reports how many
  rows were added and skipped.
- Phone: stage tabs with counts, one stage at a time, "Thêm hồ sơ" button. Empty state explains the page
  and offers Thêm hồ sơ and Nhập CSV.

## Part 3. CV builder

- Rail modes: Soạn, Mẫu CV, Thiết kế, Trợ lý AI, Kiểm tra. Top bar: name, save status, undo, redo,
  history, ATS score (opens Kiểm tra), Tải PDF with the other formats, ⋯ menu.
- Soạn: basics card, then connected section rows (drag handle, icon, name, count or "Thêm", ⋯ menu with
  rename, move up, move down). Entries: expandable cards, bullets with their audit result right below.
- Kiểm tra: score card, then "Cần sửa" and "Đối chiếu JD"; the metrics below. All wording comes from
  computed results.
- The canvas keeps its geometry, selection, inline editing, splitter, shortcuts and URL state. Only its
  chrome (zoom pill, action bar, popovers) is restyled.
- Dragging starts from the handle only, so rows scroll by touch.
- Three existing faults are fixed (added at the owner's request, 2026-12-25):
  - History belongs to one CV. Snapshots saved before the fix carry no CV, so they stay available in a
    separate "Bản lưu cũ" group instead of being guessed or deleted.
  - The pasted job description is kept per CV, on this device (the backend has no field for it).
  - The save status tells the truth: saving, saved, saved on this device only (server unreachable), or
    not saved, the last two with a retry. The app also retries by itself when the connection is back.

## Part 4. Cover letter

- Same frame; modes Soạn, AI viết, Thiết kế (phone adds Xem thư). Sender, recipient and content are
  collapsible sections. Letters use the `letter` colour.
- An AI draft can be undone from the snackbar.
- "Lưu vào Dashboard" is gone: a letter opened without an id is created in the workspace on its first
  edit and the URL gains `?id=`. Opening the page and leaving creates nothing.

## Part 5. Templates and AI Agents

- Gallery: category filter with computed counts, search, count of results, empty state. Order: ATS
  friendly first, photo group last, never Vietnam-branded. Pressing a template opens its details with
  "Bắt đầu từ" (blank or sample), industry when a sample is chosen, and language; "Tạo CV với mẫu này"
  creates the document directly. Panel ≥ 1200px, sheet below. The public page and the workspace page
  share it.
- AI Agents: three steps (tool, permissions with name and expiry, create key and copy the command), and
  beside them the active connections with last use and expiry, and the activity list with Khôi phục in
  place. Permissions are written in words. Revoking asks first.

## Part 6. Public pages

- Header: logo, three links, language, theme, account, Tạo CV. Home: large hero with template sheets on
  shapes, a bento of four features (existing unrendered copy where it fits), the KASSA footer unchanged
  apart from its two dead links (Privacy, Terms), which are removed.
- Blog: title, search, categories with counts, one large and several smaller tonal cards; article page
  in the same style. One `h1`, `article`, `time` and real links stay.
- Auth: two-column layout from 900px, translated text, password reveal, the guest-merge choice. 404 and
  error pages in plain, translated language.
- Public CV: title and owner, preview, large Tải PDF, "Tạo CV của bạn". A network failure says so and
  offers to retry instead of "not found".

## Constraints

- Six locales at parity (vi, en, zh-CN, zh-TW, ja, ko); no clipped text in any of them.
- WCAG 2.2 AA; keyboard reachable; 48px targets on touch; reduced motion and forced colours respected.
- Public pages and other light pages load no React Aria up front (`react-aria-boundary`).
- URL parameters, localStorage keys and data attributes that other code relies on stay the same.
- `npm run lint`, `npm run typecheck`, `npm test` and `next build` pass.

## Left to the builder

Exact spacing, motion, copy in the other five locales, file split inside a feature, and the replacement
of older components and bridge tokens as screens migrate. After part 6 no screen uses the older
components or `legacy-bridge.css`, and both are deleted.
