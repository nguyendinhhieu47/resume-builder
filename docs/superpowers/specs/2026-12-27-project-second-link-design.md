# A second link for a project

Approved on 2026-12-27.

**Why.** An employer wants to open the running product and its code. A project had one link, so the
other address was plain text in the description, which cannot be pressed.

## What it does

- A project has an optional `sourceUrl` beside `url`. `url` stays the main link; CVs without
  `sourceUrl` look and behave as before. No database migration: the content is JSON.
- The form and the box over the preview get the field "Source code or other link", in six languages.
- PDF: with both links, they share one line under the name, a dot between them, each pressable. When
  they do not fit on one line, each has its own. With one link (either field) nothing changes: beside
  the name when there is room, otherwise under it.
- No words such as "Live" or "Source" on the page: an address says what it is, and projects of other
  trades have no source code.
- Word and Markdown, the shared page, the data inside the PDF, the imports and MCP carry it.

**Not in it:** any number of links, own labels, a second link for awards or certificates.

## Approaches

1. `sourceUrl` beside `url` (chosen): old CVs, agents and imports keep working.
2. A list `links[]` with labels: more freedom, but two ways to store the same address and a form of
   its own. Not needed for two links.
3. Turning addresses inside a description into links: every text would need it, in every template.

## Plan

Each step starts with its failing test.

- [x] Contract: `sourceUrl: z.string().optional()`; `node scripts/export-schemas.mjs`;
      `complete-content.ts` treats it as an optional text; the shared view keeps it (Go test).
- [x] PDF: `pdf-project-links.tsx` with `projectLinks()`, used by `pdf-sections.tsx`; `shown-cv.ts`.
- [x] Editing: `projects-form.tsx`, `pdf-popover-item-details.tsx`, `inline-field-binding.ts`, messages.
- [x] Exports and imports: `ExportEntry.addresses`, `parse-projects.ts`, `normalize-cv.ts`.
- [x] All checks of CI, a PDF of a real CV, then merge.

**Watched for:** only the second link filled in; the same address in both fields (printed once); text
that is no address (printed, no link); two addresses too long for one line or a side column; hidden projects.
