# CV Writing Rules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One CV writing standard, defined once in the frontend, sent to every AI writer as instructions and enforced by a deterministic lint in the editor, the ATS analysis, the in-app AI agent and the MCP server, never blocking a write.

**Architecture:** Pure TypeScript module `frontend/src/lib/writing-rules/` owns the rules, lexicon, thresholds, lint and prompt builder. The existing schema export script also writes `writing-rules.json` plus shared lint fixtures into a Go package `backend/internal/shared/writingrules/`, which embeds them and implements the same lint. CI fails when the exported files drift. Both test suites run the same fixture cases.

**Tech Stack:** Next.js 16 / React 19 / TypeScript (node test runner), next-intl (6 locales), Go 1.26 with `github.com/modelcontextprotocol/go-sdk`, `golang.org/x/text/unicode/norm` (already in the module graph).

**Spec:** `docs/superpowers/specs/2026-12-23-cv-writing-rules-design.md`

## Global Constraints

- Work on branch `feat/cv-writing-rules`. The working tree also holds unrelated uncommitted changes under `frontend/src/features/dashboard/**` and `frontend/src/i18n/messages/*/workspace.json`: never stage them; always `git add` explicit paths.
- Lint never blocks: no save, MCP write, agent patch or export is refused because of a finding.
- Wording findings never change any ATS score (frontend `score`/`overallScore`/breakdown, backend `ATSResult.Score`).
- Severities: `buzzword`, `weakOpener`, `firstPerson` = `warning`; `aiCliche`, `tooLong` = `info`; `placeholder` = `todo`.
- `todo` findings never reach an AI writer (`writingWarnings`) and never count in "wording issues".
- Thresholds: `tooLongWords: 40`; placeholder regex `\[[^\[\]\n]{1,30}\]`.
- Fields in scope (and codes): bullets of `experience`/`projects`/`volunteer` → all six; `personalInfo.summary` and `projects[].description` → buzzword, aiCliche, firstPerson, placeholder; `education[].highlights` → buzzword, aiCliche, placeholder. Skills and all other fields are never linted.
- Both vi and en lexicons apply to every CV. No CJK lexicon.
- Frontend: testable logic in `.ts` under `src/lib/`, relative imports with `.ts` extension (as `src/lib/role-samples`), `lib/` never imports `features/`; every new i18n key exists in all 6 locales (`en`, `vi`, `ja`, `ko`, `zh-CN`, `zh-TW`).
- Backend: `internal/shared` never imports `modules` or `wiring` (archtest). Modules import `internal/shared/writingrules` directly.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Planning ruling: the spec places the Go package under `modules/ai/domain/writingrules`; it lives in `internal/shared/writingrules` instead, because the document module's MCP tools need it too and archtest forbids one module importing another's `domain`. Same API, same data.

## Review Focus

- Vietnamese text in decomposed form (NFD, typical of text pasted from macOS/Word) must match the lexicon exactly like NFC text. (Task 1 fixture `nfd-input`.)
- Capitalised or sentence-initial phrases ("Năng Động", "PASSIONATE") must match. (Task 1 fixture `case-insensitive`.)
- Lexicon words embedded in longer words must not match: "dynamically", "aerodynamics", "mysql", "Imagine". (Task 1 fixtures `boundary-*`.)
- Content from agents is untyped JSON: missing sections, `null` summary, numbers or objects where strings are expected, entries without `id` must yield no crash and no bogus findings. (Task 2 TS test, Task 3 Go test `TestLintContent_TolerantOfMalformedContent`.)
- An MCP write whose "before" read fails, or a cover-letter write, still succeeds and simply carries no `writingWarnings`. (Task 9 test.)

---

### Task 1: Lexicon, thresholds and `lintText` (TypeScript) with shared fixtures

**Files:**
- Create: `frontend/src/lib/writing-rules/types.ts`, `frontend/src/lib/writing-rules/lexicon.ts`, `frontend/src/lib/writing-rules/lint.ts`, `frontend/src/lib/writing-rules/index.ts`
- Create: `frontend/src/lib/writing-rules/__tests__/fixtures/lint-cases.json`
- Test: `frontend/src/lib/writing-rules/__tests__/lint-text.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  export type LintField = 'bullet' | 'summary' | 'projectDescription' | 'educationBullet';
  export type WritingFindingCode = 'buzzword' | 'weakOpener' | 'firstPerson' | 'placeholder' | 'aiCliche' | 'tooLong';
  export type WritingSeverity = 'warning' | 'info' | 'todo';
  export interface WritingFinding { code: WritingFindingCode; severity: WritingSeverity; phrase: string; path?: string; itemId?: string }
  ```
- Produces (`lexicon.ts`): `WRITING_LEXICON: Record<'buzzword'|'weakOpener'|'aiCliche'|'firstPerson', { vi: readonly string[]; en: readonly string[] }>`, `WRITING_THRESHOLDS = { tooLongWords: 40, placeholderMaxChars: 30 } as const`, `SEVERITY_BY_CODE: Record<WritingFindingCode, WritingSeverity>`, `FIELD_CODES: Record<LintField, readonly WritingFindingCode[]>`.
- Produces (`lint.ts`): `lintText(text: string, field: LintField): WritingFinding[]` (no `path`/`itemId`).
- Fixture file shape (consumed by Task 3 Go tests): `[{ "name": string, "field": LintField, "text": string, "expected": [{ "code": WritingFindingCode, "phrase": string }] }]`. Comparison is order-insensitive (sort by code, then phrase).

- [ ] **Step 1: Write the lexicon data and the fixtures (data only, no lint yet)**

  Lexicon = the spec's "Lexicon (initial seed)" lists verbatim, stored lower-case NFC. `firstPerson`: vi `['tôi', 'mình']`, en `['i', 'my', 'me']`. `FIELD_CODES` = the Global Constraints field table.

  `lint-cases.json` must contain at least these cases (names are referenced by the Review Focus):

  | name | field | text | expected |
  | :-- | :-- | :-- | :-- |
  | `vi-example-bad` | bullet | `Chịu trách nhiệm chăm sóc khách hàng, năng động, chịu được áp lực cao` | weakOpener `Chịu trách nhiệm`; buzzword `năng động`; buzzword `chịu được áp lực cao` |
  | `vi-example-good` | bullet | `Xử lý trung bình 60 yêu cầu/ngày qua hotline và Zalo, giữ tỷ lệ hài lòng 95% trong 6 tháng` | (none) |
  | `nfd-input` | bullet | `năng động` written in NFD (`"năng động"`) | buzzword `năng động` (phrase reported in NFC) |
  | `case-insensitive` | summary | `PASSIONATE engineer. Năng Động.` | buzzword `PASSIONATE`; buzzword `Năng Động` |
  | `boundary-dynamic` | bullet | `Built aerodynamics tooling that dynamically scales` | (none) |
  | `boundary-first-person` | bullet | `Migrated MySQL clusters; Imagine-to-print pipeline` | (none) |
  | `first-person-en` | bullet | `I led my team of 5` | firstPerson `I`; firstPerson `my` |
  | `first-person-vi` | bullet | `Tôi xây dựng hệ thống báo cáo cho mình` | firstPerson `Tôi`; firstPerson `mình` |
  | `opener-only-at-start` | bullet | `Giảm 20% chi phí, có tham gia đàm phán` | (none) |
  | `opener-after-bullet-char` | bullet | `• Responsible for onboarding` | weakOpener `Responsible for` |
  | `longest-overlap-wins` | bullet | `Chịu được áp lực cao` | buzzword `Chịu được áp lực cao` (not also `chịu được áp lực`) |
  | `placeholder` | bullet | `Increased retention by [X%] across [N users]` | placeholder `[X%]`; placeholder `[N users]` |
  | `placeholder-too-long` | bullet | a bracket with 31 characters inside | (none) |
  | `ai-cliche` | bullet | `Spearheaded a seamless migration` | aiCliche `Spearheaded`; aiCliche `seamless` |
  | `too-long` | bullet | 41 words | tooLong `41` |
  | `summary-no-opener-check` | summary | `Responsible for nothing` | (none) |
  | `education-reduced` | educationBullet | `I was responsible for a dynamic club` | buzzword `dynamic` |
  | `dedupe` | bullet | `passionate and passionate` | buzzword `passionate` (once) |

- [ ] **Step 2: Write the failing test** `lint-text.test.ts`: loads `fixtures/lint-cases.json`, and for each case `test(case.name, ...)` asserts `lintText(text, field).map(({code, phrase}) => ({code, phrase}))` equals `expected` after sorting; plus `test('severity follows SEVERITY_BY_CODE')` asserting each returned finding's `severity === SEVERITY_BY_CODE[code]`.

- [ ] **Step 3: Run it to see it fail**

  Run: `cd frontend && node --experimental-strip-types --test src/lib/writing-rules/__tests__/lint-text.test.ts`
  Expected: FAIL (`lintText` not exported).

- [ ] **Step 4: Implement `lintText`** in `lint.ts`. Matching rules (these decide behaviour the fixtures pin):
  - Normalise with `text.normalize('NFC')`; lower-case per code point, keeping a one-to-one position map (a code point whose lower-case form is not a single code point stays unchanged).
  - A phrase matches at an index when neither neighbouring code point is a letter, digit or mark (`/[\p{L}\p{N}\p{M}]/u`).
  - `weakOpener`: only at the start, after stripping leading `[\s•\-–—*·]+`.
  - Overlapping matches of the same code: keep the longest.
  - `placeholder`: regex from Global Constraints on the NFC text.
  - `tooLong`: whitespace-split word count `> 40`, phrase = the count as a string.
  - `phrase` = the matched substring of the NFC text in its original case. One finding per `(code, lower-case phrase)`.
  - Only codes in `FIELD_CODES[field]` are reported.

- [ ] **Step 5: Run the test to see it pass** (same command). Expected: all cases PASS.

- [ ] **Step 6: Commit**
  ```bash
  git add frontend/src/lib/writing-rules
  git commit -m "feat(writing-rules): lexicon and lintText with shared fixtures"
  ```

### Task 2: Rules text, prompt builder and `lintCvContent` (TypeScript)

**Files:**
- Create: `frontend/src/lib/writing-rules/rules.ts`, `frontend/src/lib/writing-rules/prompt.ts`
- Modify: `frontend/src/lib/writing-rules/lint.ts`, `frontend/src/lib/writing-rules/index.ts`
- Test: `frontend/src/lib/writing-rules/__tests__/lint-content.test.ts`, `frontend/src/lib/writing-rules/__tests__/prompt.test.ts`

**Interfaces:**
- Consumes: Task 1 `lintText`, types.
- Produces:
  - `WRITING_RULES: readonly { id: 'R1'|'R2'|'R3'|'R4'|'R5'|'R6'; title: { en: string; vi: string }; text: { en: string; vi: string } }[]`
  - `WRITING_EXAMPLES: readonly { lang: 'vi' | 'en'; bad: string; good: string }[]` (the spec's Vietnamese pair, plus an English pair of the same shape)
  - `buildWritingRulesPrompt(lang: 'en' | 'vi', mode: 'brief' | 'full'): string`
  - `lintCvContent(content: unknown): WritingFinding[]` (sets `path` and `itemId`)
  - `countExportPlaceholders(content: unknown): number` (unfilled placeholders in items with `hidden !== true`)

- [ ] **Step 1: Write the failing tests**
  - `prompt.test.ts`:
    - `brief prompt names every rule`: for `en` and `vi`, the brief contains `R1`…`R6` and is at most 12 lines.
    - `full prompt lists the lexicon and examples`: the `full` prompt contains `năng động`, `responsible for`, `spearheaded`, and both example `good` strings.
    - `brief tells the writer to keep the CV language`: en brief matches `/same language as the CV/i`.
  - `lint-content.test.ts`:
    - `paths and item ids`: a CV with `experience[1].highlights[0] = "Năng động"` (entry id `e2`) yields a finding `{ code: 'buzzword', path: 'experience[1].highlights[0]', itemId: 'e2' }`; `personalInfo.summary = "I am passionate"` yields findings with `path: 'personalInfo.summary'` and no `itemId`.
    - `skills are never linted`: a skill named `Team player` yields no finding.
    - `education uses the reduced set`: `education[0].highlights[0] = "Responsible for I"` yields none.
    - `tolerates malformed content`: `lintCvContent({ experience: [{ highlights: [42, null, { a: 1 }] }], personalInfo: null, projects: 'x' })` returns `[]`; `lintCvContent(undefined)` returns `[]`.
    - `export placeholders skip hidden items`: two placeholders in a visible bullet plus one in a `hidden: true` entry → `countExportPlaceholders` returns `2`.
    - `fast enough for every keystroke`: a CV with 8 experience entries × 8 bullets of 30 words plus a 60-word summary; the mean of 20 `lintCvContent` runs is under 20 ms (spec target is well under 5 ms in the browser; the looser bound keeps CI stable).

- [ ] **Step 2: Run to see them fail**
  Run: `cd frontend && node --experimental-strip-types --test src/lib/writing-rules/__tests__/lint-content.test.ts src/lib/writing-rules/__tests__/prompt.test.ts`
  Expected: FAIL (missing exports).

- [ ] **Step 3: Implement** `rules.ts` (rule text from the spec table; English is the canonical text, Vietnamese a faithful translation with the same ids), `prompt.ts` (brief: one header line saying to write in the same language as the CV, one line per rule `R<n> <title>: <one-sentence text>`, one bad→good example line; full: header, every rule in full, the lexicon grouped by kind and language, all examples), and `lintCvContent` / `countExportPlaceholders` in `lint.ts` walking the fields in Global Constraints. Path format: `experience[i].highlights[j]`, `projects[i].highlights[j]`, `projects[i].description`, `volunteer[i].highlights[j]`, `education[i].highlights[j]`, `personalInfo.summary`. Non-string values are skipped.

- [ ] **Step 4: Run to see them pass** (same command). Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add frontend/src/lib/writing-rules
  git commit -m "feat(writing-rules): rules text, prompt builder, lintCvContent"
  ```

### Task 3: Export to Go and the Go `writingrules` package

**Files:**
- Modify: `frontend/scripts/export-schemas.mjs`, `.github/workflows/ci.yml`
- Create (generated): `backend/internal/shared/writingrules/writing-rules.json`, `backend/internal/shared/writingrules/testdata/lint-cases.json`
- Create: `backend/internal/shared/writingrules/writingrules.go`, `backend/internal/shared/writingrules/lint.go`
- Test: `backend/internal/shared/writingrules/writingrules_test.go`

**Interfaces:**
- Consumes: Task 1/2 exports.
- `writing-rules.json` shape: `{ "version": 1, "thresholds": {...}, "severity": {code: severity}, "fieldCodes": {field: [codes]}, "lexicon": {kind: {"vi": [...], "en": [...]}}, "rules": [...WRITING_RULES], "examples": [...], "prompts": { "en": { "brief": string, "full": string }, "vi": {...} } }`, written with `JSON.stringify(x, null, 2) + '\n'`.
- Produces (Go, package `writingrules`):
  ```go
  type Finding struct {
      Code     string `json:"code"`
      Severity string `json:"severity"`
      Phrase   string `json:"phrase"`
      Path     string `json:"path,omitempty"`
      ItemID   string `json:"itemId,omitempty"`
  }
  func LintText(text, field string) []Finding
  func LintContent(content map[string]any) []Finding
  func LintChanges(before, after map[string]any) []Finding // excludes severity "todo"
  func PromptBrief(lang string) string                       // unknown lang → "en"
  func PromptFull(lang string) string
  func Lexicon() map[string]map[string][]string
  ```

- [ ] **Step 1: Extend the export script** so `node scripts/export-schemas.mjs` also writes the two files above (import `src/lib/writing-rules/index.ts` through the script's existing `.ts` require hook; copy the fixtures file byte-for-byte). Update the CI step's `git diff --exit-code` to include `../backend/internal/shared/writingrules`. Run the script and confirm both files appear.

- [ ] **Step 2: Write the failing Go tests** in `writingrules_test.go`:
  - `TestLintText_SharedFixtures`: loads `testdata/lint-cases.json`, runs `LintText` per case, compares `(code, phrase)` sets; also checks severity against the embedded `severity` map.
  - `TestLintContent_PathsMatchTypeScript`: the same CV as Task 2 `paths and item ids` gives the same `Path`/`ItemID`.
  - `TestLintContent_TolerantOfMalformedContent`: the malformed input from Task 2 returns no findings and does not panic; `LintContent(nil)` returns none.
  - `TestLintChanges_OnlyChangedText`: before `experience:[{id:"e1", highlights:["Năng động 1","Led team"]}]`, after the same entry with `["Năng động 1","Passionate builder"]` → only `Passionate` reported, with `ItemID "e1"`; a new entry `e2` reports all its bullets; changed `personalInfo.summary` is reported, unchanged is not; a `[X%]` placeholder in changed text is **not** reported.
  - `TestPrompts`: `PromptBrief("vi")` contains `R1`; `PromptBrief("ja") == PromptBrief("en")`; `PromptFull("en")` contains `spearheaded`.

- [ ] **Step 3: Run to see them fail**
  Run: `cd backend && go test ./internal/shared/writingrules/...`
  Expected: FAIL (undefined functions).

- [ ] **Step 4: Implement** `writingrules.go` (`//go:embed writing-rules.json`, parsed once with `sync.OnceValue`; panic on malformed embed is acceptable since CI generates it) and `lint.go` with the Task 1 matching rules: NFC via `golang.org/x/text/unicode/norm` (make it a direct dependency in `go.mod`), rune-wise `unicode.ToLower`, boundaries via `unicode.IsLetter/IsDigit/IsMark`, same opener stripping, longest-overlap, regex, word count, dedupe. `LintChanges` matches entries by `id`; a bullet is changed when its exact string is not among the same entry's bullets before.

- [ ] **Step 5: Run to see them pass** (same command), then `go vet ./... && go test ./internal/archtest/...`. Expected: PASS.

- [ ] **Step 6: Commit**
  ```bash
  git add frontend/scripts/export-schemas.mjs .github/workflows/ci.yml backend/internal/shared/writingrules backend/go.mod backend/go.sum
  git commit -m "feat(writing-rules): export rules to Go and add shared Go lint"
  ```

### Task 4: EzCV's own content passes, and the verb list stops rewarding clichés

**Files:**
- Modify: `frontend/src/features/cv-workbench/lib/ats-evaluator.ts` (remove `spearheaded`, `orchestrated`, `championed` from `POWER_ACTION_VERBS`)
- Modify as needed: `frontend/src/lib/resume-presets.ts`, `frontend/src/features/cv-workbench/lib/sample-data.ts`, `frontend/src/lib/role-samples/**`
- Test: `frontend/src/features/cv-workbench/lib/__tests__/builtin-content-lint.test.ts`

**Interfaces:**
- Consumes: Task 2 `lintCvContent`.

- [ ] **Step 1: Write the failing test** `builtin-content-lint.test.ts`:
  - `industry starters have no wording warnings`: for each industry in `['general','business','creative','tech','academic']` and each of the 6 locales, `lintCvContent(createStarterCvForIndustry(industry, lang).content).filter(f => f.severity === 'warning')` is empty (message lists the findings).
  - `sample data has no wording warnings`: same for every CV exported by `sample-data.ts`.
  - `role samples have no wording warnings`: same for `createRoleSampleCv(role)` for every `SAMPLE_ROLES` entry.
  - `cliché verbs are no longer power verbs`: `auditBulletPoint('Spearheaded X').hasActionVerb === false`, `auditBulletPoint('Led X').hasActionVerb === true`.

- [ ] **Step 2: Run to see it fail**
  Run: `cd frontend && node --experimental-strip-types --test src/features/cv-workbench/lib/__tests__/builtin-content-lint.test.ts`
  Expected: FAIL listing the offending phrases.

- [ ] **Step 3: Rewrite each reported phrase** in the built-in content (keep meaning; replace self-praise with evidence or remove it) and edit `POWER_ACTION_VERBS`.

- [ ] **Step 4: Run it to pass**, then `npm test` (whole suite). Expected: PASS. Photo template previews must not change visually: run `node scripts/render-templates.mjs --ids photo-all` only if role-sample text changed, and confirm the diff is text-only.

- [ ] **Step 5: Commit** the changed files by path with message `fix(content): built-in CV content follows the writing rules`.

### Task 5: Wording findings in the ATS analysis (frontend and backend), score unchanged

**Files:**
- Modify: `frontend/src/features/cv-workbench/lib/ats-evaluator.ts`, `frontend/src/features/cv-workbench/components/analyzer/ats-live-analyzer.tsx`, `frontend/src/i18n/messages/*/workbench.json`
- Modify: `backend/internal/modules/ai/domain/ats.go`, `backend/internal/modules/ai/delivery/mcp/tools.go` (`analyzeOut`)
- Test: `frontend/src/features/cv-workbench/lib/__tests__/ats-writing-findings.test.ts`, `backend/internal/modules/ai/domain/ats_writing_test.go`

**Interfaces:**
- Consumes: Task 2 `lintCvContent`; Task 3 `writingrules.LintContent`.
- Produces: `AtsEvaluationResult.writingFindings: WritingFinding[]`; `AtsSuggestionCode` member `{ code: 'wordingIssues'; count: number }` (count of `warning` findings); Go `ATSResult.WritingFindings []writingrules.Finding \`json:"writingFindings"\``; MCP `analyze_ats` output field `writingFindings`.

- [ ] **Step 1: Write failing tests**
  - TS `score is unaffected by wording`: two CVs identical except one bullet `Led team of 5` vs `Led team of 5, năng động` → equal `score`, `overallScore` and `breakdown`; the second has one `buzzword` finding and a `wordingIssues` code with `count: 1`.
  - TS `info and todo do not count`: a bullet with only `seamless` and `[X%]` → no `wordingIssues` code, but `writingFindings` has both.
  - Go `TestEvaluateATSHeuristic_WritingFindingsDoNotChangeScore`: same pair → equal `Score`, second has one finding.

- [ ] **Step 2: Run to fail**: `cd frontend && node --experimental-strip-types --test src/features/cv-workbench/lib/__tests__/ats-writing-findings.test.ts` and `cd backend && go test ./internal/modules/ai/domain/...`. Expected: FAIL.

- [ ] **Step 3: Implement** the fields; in the analyzer add a `wordingIssues` case next to the existing `lowSkills` case rendering `t('suggestions.wordingIssues', { count })` (follow the key path the existing cases use). i18n `wordingIssues`: en `"Wording: {count} phrases to improve"`, vi `"Cách dùng từ: {count} chỗ nên sửa"`, and translations in ja, ko, zh-CN, zh-TW.

- [ ] **Step 4: Run to pass**, then `npm test`, `npx tsc --noEmit`, `npx eslint src`, `go test ./...`. Expected: all PASS.

- [ ] **Step 5: Commit** by path: `feat(ats): report wording findings beside the score`.

### Task 6: Editor hint chips

**Files:**
- Create: `frontend/src/features/cv-workbench/components/editor/writing-finding-chips.tsx`
- Modify: `experience-form.tsx`, `projects-form.tsx`, `volunteer-form.tsx`, `education-form.tsx`, `basics-form.tsx` (summary) in `frontend/src/features/cv-workbench/components/editor/`, and the project description field in `projects-form.tsx`
- Modify: `frontend/src/i18n/messages/*/workbench.json`

**Interfaces:**
- Consumes: Task 1 `lintText`, `LintField`.
- Produces: `WritingFindingChips({ text, field }: { text: string; field: LintField })` rendering nothing when there are no findings.

- [ ] **Step 1: Add i18n keys** `workbench.writingLint.<code>.label` and `.fix` for the six codes in all 6 locales. en/vi labels: buzzword "Buzzword"/"Từ sáo rỗng"; weakOpener "Weak opener"/"Mở đầu yếu"; firstPerson "First person"/"Ngôi thứ nhất"; placeholder "Needs a number"/"Cần điền số liệu"; aiCliche "Overused word"/"Từ bị lạm dụng"; tooLong "Too long"/"Quá dài". `.fix` is one short sentence (builder's wording). The existing message-parity test must pass.

- [ ] **Step 2: Implement the component**: one chip per finding in the existing live-audit chip style (10px mono); label + `phrase` (for `tooLong`, the label uses the count); colour `var(--p-status-gap)` for `warning`, `var(--text-tertiary)` for `info` and `todo`; `title` = the `.fix` text. Compute with `useMemo` on `text`.

- [ ] **Step 3: Mount it** under each bullet next to the existing audit row (experience, projects, volunteer with `field="bullet"`; education with `"educationBullet"`), under the summary textarea (`"summary"`) and under the project description (`"projectDescription"`).

- [ ] **Step 4: Verify**: `npx tsc --noEmit`, `npx eslint src`, `npm test` pass. Run `npm run dev`, open the editor, type `Năng động, chịu trách nhiệm` into an experience bullet and `[X%]` into the summary, and confirm the chips appear and disappear when the text is fixed. Skills section shows no chips.

- [ ] **Step 5: Commit** by path: `feat(editor): live writing hints under bullets and summary`.

### Task 7: Export confirm for unfilled placeholders

**Files:**
- Modify: `frontend/src/features/cv-workbench/components/builder-toolbar.tsx`, `frontend/src/i18n/messages/*/workbench.json`

**Interfaces:**
- Consumes: Task 2 `countExportPlaceholders`.

- [ ] **Step 1: Implement**: in `handleDownloadPdf`, before rendering, `const n = countExportPlaceholders(cv.content)`; if `n > 0`, open a small modal (existing modal styles) with title/body (`{count}`), buttons "Fix first" (closes) and "Export anyway" (continues the existing export). Other export formats (JSON, Markdown, Word) are not interrupted. i18n keys `workbench.toolbar.placeholderConfirm.{title,body,fixFirst,exportAnyway}` in 6 locales; vi body: `"CV còn {count} chỗ trống như [X%] chưa điền số liệu."`.

- [ ] **Step 2: Verify**: tsc, eslint, `npm test`; in the dev server, a CV with `[X%]` shows the dialog on PDF export, "Export anyway" downloads, "Fix first" closes; a CV without placeholders exports directly; a placeholder only in a hidden item does not trigger it.

- [ ] **Step 3: Commit** by path: `feat(export): confirm before exporting a PDF with unfilled placeholders`.

### Task 8: In-app AI follows the rules

**Files:**
- Modify: `backend/internal/modules/ai/app/agent.go` (`buildAgentSystemPrompt`), `backend/internal/modules/ai/app/toolkit.go` (`patch_cv_content`), `backend/internal/modules/ai/domain/assistant.go` (`BuildPrompt`, `SynthesizeHeuristic`), `backend/internal/modules/ai/app/review.go`
- Test: `backend/internal/modules/ai/app/agent_writing_test.go`, `backend/internal/modules/ai/domain/assistant_writing_test.go`

**Interfaces:**
- Consumes: Task 3 `PromptBrief`, `LintChanges`, `LintText`.
- Produces: `patch_cv_content` tool result JSON gains `"writingWarnings": [Finding...]` and `"writingNote"` (only when warnings exist): `"Fix these in text you wrote with another patch_cv_content call. Leave [placeholders] for the user."`

- [ ] **Step 1: Write failing tests**
  - `TestAgentSystemPrompt_IncludesWritingRules`: prompt for locale `vi` contains `PromptBrief("vi")`; for `en` contains `PromptBrief("en")`.
  - `TestPatchCVContent_ReturnsWarningsForChangedTextOnly`: working content has a user bullet `Năng động`; a patch adds a bullet `Passionate builder` to the same entry → tool result JSON has exactly one warning (`passionate`) and the proposal is still created.
  - `TestPatchCVContent_NoWarningsKeyWhenClean`: clean patch → no `writingWarnings` key.
  - `TestBuildPrompt_IncludesBriefRules`: every action's prompt contains `R1`.
  - `TestSynthesizeHeuristic_IsHonestAndClean`: for actions `rewrite_bullet`, `tailor_summary`, and the default, `LintText(result, "bullet"/"summary")` has no `warning`, `aiCliche` is absent, and the result contains no unbracketed number with `%` or `x` (regex `(^|[^\[])\d+(\.\d+)?\s?(%|x)\b`); for `cover_letter`, no `buzzword`/`aiCliche` findings.
  - `TestReviewSystemPrompt_IncludesBriefRules` (extract the prompt builder into a function if needed to test it).

- [ ] **Step 2: Run to fail**: `cd backend && go test ./internal/modules/ai/...`. Expected: FAIL.

- [ ] **Step 3: Implement**: append `writingrules.PromptBrief(lang)` (lang `vi` when locale starts with `vi`, else `en`) to the agent and review prompts; append `PromptBrief("en")` to `BuildPrompt` output; in `patch_cv_content` call `LintChanges(prevMap, nextMap)` and add the fields; rewrite `SynthesizeHeuristic` strings to drop "Spearheaded", "Results-driven", "Proven track record", "proven track record", and replace invented metrics with placeholders such as `[X%]`.

- [ ] **Step 4: Run to pass**, then `go vet ./... && go test ./...`. Expected: PASS.

- [ ] **Step 5: Commit** by path: `feat(ai): in-app AI writes by the shared rules and gets wording feedback`.

### Task 9: MCP follows the rules

**Files:**
- Modify: `backend/internal/wiring/mcpserver/server.go` (Instructions), `backend/internal/modules/ai/delivery/mcp/tools.go` (new tool), `backend/internal/modules/document/delivery/mcp/tools.go` (write tools, prompts, `DocumentDTO`)
- Test: `backend/internal/wiring/mcpserver/server_test.go` (new test functions using the existing in-memory harness of `TestMCPServerAuthScopingAndSafeWrite`)

**Interfaces:**
- Consumes: Task 3 package.
- Produces:
  - Tool `get_writing_guidelines`, read-only, no auth. Input `{ "language"?: "en" | "vi" }`. Output `{ "language": string, "guidelines": string /* PromptFull */, "lexicon": map }`.
  - `writeOut.WritingWarnings []writingrules.Finding \`json:"writingWarnings,omitempty"\`` (patch and update); `DocumentDTO.WritingWarnings []writingrules.Finding \`json:"writingWarnings,omitempty"\`` set only by `create_document` for resumes.

- [ ] **Step 1: Write failing tests** (in `server_test.go`):
  - `TestMCPInstructionsIncludeWritingRules`: the initialize result's instructions contain `R1` and `get_writing_guidelines`, and still contain `expectedUpdatedAt`.
  - `TestMCPGetWritingGuidelines`: an anonymous session calls it with `{"language":"vi"}` and gets `guidelines` containing `năng động`; with no input, `language == "en"`.
  - `TestMCPPatchReturnsWritingWarningsForChangedText`: authenticated session; seed a resume whose experience entry has `Năng động`; patch adding `Passionate builder` → success, `writingWarnings` has exactly one finding; a clean patch → no `writingWarnings` key.
  - `TestMCPWriteNeverBlockedByWording`: `update_document_content` with buzzword-heavy content succeeds and returns warnings; `create_document` for a cover letter succeeds with no `writingWarnings`.
  - `TestMCPPromptsIncludeWritingRules`: `GetPrompt("tailor_resume_to_jd")` text contains `R1`.
  - `TestMCPAnalyzeATSReturnsWritingFindings`.

- [ ] **Step 2: Run to fail**: `cd backend && go test ./internal/wiring/mcpserver/...`. Expected: FAIL.

- [ ] **Step 3: Implement**:
  - Instructions: existing text + `" "` + `writingrules.PromptBrief("en")` + `" Call get_writing_guidelines before writing CV text. Write tools return writingWarnings for text you changed: fix those with another patch, and leave [placeholders] for the user to fill."`
  - Patch/update: read the current document with `deps.Docs.Get(ctx, p.UserID, docID)` before writing. If that read fails, still write and omit warnings. After a successful write of a resume, set `WritingWarnings = LintChanges(before, after)`.
  - Create: `LintChanges(map{}, content)` for resumes.
  - Append one sentence to the three write tools' descriptions pointing at `get_writing_guidelines` and `writingWarnings`.
  - Append `PromptBrief("en")` to both prompt texts.
  - Add `writingFindings` to `analyzeOut`.

- [ ] **Step 4: Run to pass**, then `go vet ./... && go test ./...` and `golangci-lint run ./...` if available. Expected: PASS.

- [ ] **Step 5: Commit** by path: `feat(mcp): writing guidelines tool, instructions and wording warnings`.

### Task 10: Whole-branch verification

- [ ] Run `cd frontend && node scripts/export-schemas.mjs && git diff --exit-code -- ../backend/internal/shared/writingrules ../backend/internal/modules/document/domain/schemas src/contracts`. Expected: no diff.
- [ ] Run `npm run lint && npx tsc --noEmit && npm test && npm run build` in `frontend`, and `go vet ./... && go test ./...` in `backend`. Expected: all pass.
- [ ] Open a local MCP session (the in-memory test is enough) or the dev server, and confirm one end-to-end case: an agent patch adding "Năng động" returns one warning, and the editor shows the chip on the same text.
