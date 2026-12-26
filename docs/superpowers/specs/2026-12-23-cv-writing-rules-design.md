# CV writing rules: one standard for every writer (design)

Date: 2026-12-23. Status: approved in conversation; builder check done (3 questions resolved).

## Intent

EzCV is making "edit your CV with an AI" a main feature. CV text reaches a document from four writers: the in-app AI
assistant, external agents over MCP (Claude Code, Codex, and later Claude/ChatGPT/Gemini web), a chatbot used through
copy-paste (part 2 of this programme), and the user typing in the editor. Today only the in-app assistant gets any
writing guidance, external agents get none (the MCP server instructions only cover concurrency), and nothing anywhere
detects buzzwords. The result depends on which writer was used.

This design gives EzCV **one writing standard**, stored once, that is:

1. sent to every AI writer as instructions, and
2. checked by EzCV itself (a deterministic "lint") on the text, whoever wrote it, so a writer that ignored the
   instructions is still caught, and a non-technical user typing "Năng động, nhiệt huyết" gets a gentle suggestion.

Many users are non-technical Vietnamese job seekers. The standard must make their CVs better without them having to
learn the rules, and without nagging.

This is part 1 of 3. Part 2 (a no-setup "use your own chatbot" copy-paste flow) and part 3 (OAuth so Claude, ChatGPT
and Gemini web can connect to `/mcp`) are separate designs. Part 2 consumes the prompt builder defined here.

## Goals

- G1. A single source of truth for the rules, the phrase lists (lexicon), and the thresholds, consumed by the frontend
  and the Go backend without hand-copying.
- G2. Every AI writing path includes the rules: in-app chat agent, `assist` (rewrite bullet, tailor summary), AI review,
  MCP server instructions, MCP prompts, and a new MCP tool to fetch the full guidelines.
- G3. A lint that finds rule breaks in CV text and reports them with location. It runs live in the editor, after every
  MCP content write, after the in-app agent's content patches, and in ATS analysis.
- G4. Lint never blocks: no save, write, or export is refused because of a finding.
- G5. Same input gives the same findings in TypeScript and Go (shared test fixtures).

## Non-goals

- The copy-paste flow UI and OAuth (parts 2 and 3).
- Buzzword or opener lists for Chinese, Japanese, Korean. Those languages get the general rules in prompts only.
- Linting cover letters. Cover-letter prompts get the rules text, but no cover-letter lint in this part.
- LLM-based checking. The lint is deterministic phrase and pattern matching.
- Inline underlining inside the editor's textareas (see Editor surface for what is shown instead).

## Anti-goals (would be a failure even if it works)

- Nagging: hints on the Skills section, on names, on the education list, or on text the user has not written yet.
- Punishing roles that cannot be measured (teachers, nurses, designers): a missing number is never a warning.
- Any change of the ATS score because of wording (owner decision: wording is reported beside the score).
- Rules or lists drifting between frontend and backend, or between surfaces.
- EzCV's own starter and sample CVs failing EzCV's own lint.

## The rules (content)

The rule text exists in English and Vietnamese. Other UI languages fall back to English for prompt text. AI writers are
always told to write in the CV's own language, whatever the language of the instructions.

| Id | Rule | Checked by lint |
| :-- | :-- | :-- |
| R1 Honesty | Never invent employers, titles, dates, degrees, or numbers. Do not inflate a role ("took part" never becomes "led"). When a number is missing, an AI writes a placeholder such as `[X%]` or `[N khách hàng]` for the user to fill. | Unfilled placeholder (`placeholder`) |
| R2 Bullets | Use the XYZ shape: result X, measured by Y, by doing Z. Start with an action verb. Quantify when possible, but never force it: roles that are hard to measure state scope, frequency, or scale instead. About two lines at most. | Weak opener (`weakOpener`), too long (`tooLong`); existing verb/metric chips stay |
| R3 Wording | No self-praise without evidence (buzzwords). No AI-flavoured clichés. No first person ("tôi", "I") in bullets. | `buzzword`, `aiCliche`, `firstPerson` |
| R4 Summary / objective | 2 to 4 sentences: role, years of experience, two or three strengths with evidence, the direction sought. Not generic. | Buzzwords, clichés, first person, placeholders (same checks as bullets, no opener check) |
| R5 Skills | Concrete tools and skills. Add a job-description keyword only if the candidate really has it. | Not linted (anti-goal) |
| R6 How an AI edits | Write in the CV's language, change only what was asked, keep item ids, explain each change in one line. | Not linted |

Worked example (Vietnamese, used in prompts and tests):

- Bad: "Chịu trách nhiệm chăm sóc khách hàng, năng động, chịu được áp lực cao"
- Good: "Xử lý trung bình 60 yêu cầu/ngày qua hotline và Zalo, giữ tỷ lệ hài lòng 95% trong 6 tháng"

An English example of the same shape is included alongside it.

## Lint: what is checked, where

### Finding codes and severity

| Code | Severity | Meaning |
| :-- | :-- | :-- |
| `buzzword` | warning | Self-praise phrase from the lexicon |
| `weakOpener` | warning | Bullet starts with a weak opener from the lexicon |
| `firstPerson` | warning | First-person pronoun in a bullet or summary |
| `placeholder` | todo | Unfilled bracket placeholder, e.g. `[X%]` (see Placeholders) |
| `aiCliche` | info | Overused, AI-flavoured word |
| `tooLong` | info | Bullet longer than the word threshold |

A finding carries: `code`, `severity`, the matched `phrase` (as it appears in the text), and a location (see API).

### Placeholders are a to-do, not a mistake (builder's call)

R1 tells AI writers to insert placeholders instead of inventing numbers, so a placeholder is the honest outcome, not a
rule break. Therefore `placeholder` has its own severity `todo`, which:

- never changes any score;
- is never sent back to an AI writer in `writingWarnings` (so no model is nudged into inventing a value or deleting
  the placeholder to make the warning go away);
- shows in the editor as a "needs a number" chip and is the only thing that triggers the export confirm step.

### Fields in scope

- `personalInfo.summary`: `buzzword`, `aiCliche`, `firstPerson`, `placeholder`.
- `experience[].highlights`, `projects[].highlights`, `volunteer[].highlights`: all six codes.
- `projects[].description`: `buzzword`, `aiCliche`, `firstPerson`, `placeholder`.
- `education[].highlights`: `buzzword`, `aiCliche`, `placeholder` only (these lines are often "GPA 3.6, học bổng").
- Everything else, including skills, languages, titles, company names: out of scope.
- Hidden items (`hidden: true`) are still linted in the editor but excluded from the export check.

### Matching semantics

- Text is normalised to Unicode NFC and lower-cased before matching. Vietnamese is matched with its diacritics (no
  accent-stripped matching, to avoid false positives).
- Both the Vietnamese and English lexicons apply to every CV, whatever its language. Vietnamese tech CVs often mix
  English, and the phrases are distinctive enough that this does not need language detection.
- Phrase matches respect word boundaries (a letter or digit, including Vietnamese letters, may not touch either side of
  the match). "dynamic" does not match "aerodynamics".
- `weakOpener` matches only at the start of a bullet, after stripping leading bullet characters and whitespace.
- `firstPerson`: Vietnamese "tôi", "mình"; English "i", "my", "me" as whole words. ("em" is excluded: too many false
  positives.)
- `placeholder`: a bracketed token of 1 to 30 characters with no nested brackets, `\[[^\[\]\n]{1,30}\]`.
- `tooLong`: more than 40 whitespace-separated words. The threshold lives in the shared data so it can be tuned.
- One finding per distinct phrase per field (a phrase repeated in the same bullet reports once).

### Lexicon (initial seed)

The seed lists below ship in the shared data and are extended by the builder only with phrases of the same kind. Tests
pin a representative subset.

- **buzzword, vi:** năng động; nhiệt huyết; nhiệt tình; chịu được áp lực cao; chịu được áp lực; ham học hỏi; cầu tiến;
  có tinh thần trách nhiệm; trách nhiệm cao; chăm chỉ; trung thực; cẩn thận; tỉ mỉ; hòa đồng; nhanh nhẹn;
  tư duy đột phá; làm việc nhóm tốt; giao tiếp tốt; thích nghi nhanh; đam mê.
- **buzzword, en:** passionate; results-driven; results-oriented; detail-oriented; hard-working; hardworking;
  team player; self-starter; go-getter; highly motivated; self-motivated; dynamic; think outside the box;
  proven track record; fast learner; quick learner; excellent communication skills; strong work ethic; rockstar;
  ninja; guru.
- **weakOpener, vi:** chịu trách nhiệm; tham gia; hỗ trợ; phụ trách; được giao; làm việc với; thực hiện các công việc.
- **weakOpener, en:** responsible for; helped; assisted; worked on; involved in; participated in; duties included;
  tasked with.
- **aiCliche, en:** spearheaded; orchestrated; championed; leveraged; utilized; synergy; cutting-edge; seamless;
  seamlessly; robust; innovative; pivotal; holistic; game-changer; world-class; state-of-the-art; empowered; delve.
- **aiCliche, vi:** tận dụng tối đa; giá trị vượt trội; giải pháp toàn diện; đóng vai trò then chốt; góp phần không nhỏ;
  hệ sinh thái.

### Conflict with today's action-verb list

`POWER_ACTION_VERBS` in `frontend/src/features/cv-workbench/lib/ats-evaluator.ts` currently rewards "spearheaded",
"orchestrated", "championed". These move out of that list and into `aiCliche`. A bullet that starts with one of them
then has no recognised action verb, which is intended: the hint suggests a plainer verb.

### ATS score impact (decided by the owner: option A, no score change)

Wording findings do not change any ATS score, in the frontend or the backend. The ATS score keeps measuring what it
measures today (machine readability, XYZ and metrics, keyword match); wording is about the impression on a human
reader and is reported next to the score, not inside it.

- Frontend: `evaluateAtsCompliance` keeps its weights and outputs unchanged, and additionally returns
  `writingFindings: WritingFinding[]`. The live analyzer shows a separate line, e.g. "Cách dùng từ: 3 chỗ nên sửa"
  (count of `warning` findings; `info` and `todo` are listed but not counted), linking to the affected items.
- A new suggestion code `{ code: 'wordingIssues'; count: number }` joins `AtsSuggestionCode` when warnings exist.
- Backend: `EvaluateATSHeuristic` keeps its score unchanged and adds `writingFindings` to its result (used by MCP
  `analyze_ats` and the agent's `analyze_ats` tool).
- Considered and rejected: deducting up to 10 points from the overall score everywhere (stronger nudge, but existing
  CVs' scores would drop on release, and the readability category is not part of the overall score today).

## Architecture

### Approaches considered

1. **Frontend TypeScript is the source; a script exports a JSON file that Go embeds; CI fails on drift** (chosen, the
   builder's call stated to the user). This is exactly how the CV content schema already flows
   (`frontend/scripts/export-schemas.mjs` writes into `backend/internal/modules/document/domain/schemas`, CI runs it
   and `git diff --exit-code`). The editor lints synchronously with no network call; the backend gets the same data.
2. Backend is the source; the frontend fetches the rules from an API. Rejected: the editor lint would wait on a
   request, mock mode and tests need fixtures, and it breaks the existing direction of shared contracts.
3. Two hand-maintained copies with a parity test. Rejected: guaranteed drift, and the same work twice.

### Shared data and modules

- `frontend/src/lib/writing-rules/` (pure `.ts`, testable by `npm test`, no `features/` imports):
  - `rules.ts`: the rule list (ids, en and vi text, the worked examples).
  - `lexicon.ts`: the phrase lists by kind and language, and thresholds (`tooLongWords: 40`, placeholder max length).
  - `lint.ts`: `lintText(text, field)` and `lintCvContent(content)`.
  - `prompt.ts`: `buildWritingRulesPrompt(lang: 'en' | 'vi', mode: 'brief' | 'full'): string`. `brief` is at most
    about 10 lines for system prompts and MCP server instructions; `full` adds every rule, the lexicon, and examples
    (used by the MCP tool and by part 2).
- Export: extend `frontend/scripts/export-schemas.mjs` (or a sibling script run by the same CI step) to write
  `writing-rules.json` (rules, lexicon, thresholds, and the two prompt texts per language) into
  `backend/internal/modules/ai/domain/writingrules/`, embedded with `go:embed`. The CI drift check covers the new
  path.
- Go package `writingrules`: loads the embedded JSON once, exposes `LintContent(content map[string]any) []Finding`,
  `PromptBrief(lang string) string`, `PromptFull(lang string) string`, and the guideline data for the MCP tool.
- Parity fixtures: one JSON file of cases (input text, field, expected findings) lives with the TS tests and is copied
  by the export step next to the Go package. Both test suites run every case. A case that passes in one language and
  fails in the other fails CI.

### API shapes

```ts
type LintField = 'summary' | 'bullet' | 'educationBullet' | 'projectDescription';
type WritingFindingCode = 'buzzword' | 'weakOpener' | 'firstPerson' | 'placeholder' | 'aiCliche' | 'tooLong';
interface WritingFinding {
  code: WritingFindingCode;
  severity: 'warning' | 'info' | 'todo';
  phrase: string;            // as it appears in the text
  path?: string;             // set by lintCvContent, e.g. "experience[2].highlights[0]" or "personalInfo.summary"
  itemId?: string;           // the entry id when the field belongs to an entry
}
```

Go mirrors this with JSON tags `code`, `severity`, `phrase`, `path`, `itemId`.

## Surfaces

### Editor (frontend)

- The live chip row under each bullet (`experience-form.tsx`, `projects-form.tsx`, and the volunteer form if it shows
  bullets) gains one chip per finding: a short label ("Buzzword", "Mở đầu yếu", ...) plus the phrase, in the existing
  chip style. `warning` uses the existing "gap" colour, `info` the tertiary text colour. Tooltip gives the one-line fix.
- The summary field gets the same chip row under it.
- No underline inside the textarea (non-goal); the chip names the exact phrase instead.
- All chip labels and tooltips are i18n keys in all 6 locales (parity is required by the existing message tests).

### Export

- When exporting a PDF from the editor and `placeholder` findings exist in visible items, a confirm step shows how many
  placeholders are unfilled, with "Fix first" (closes the dialog) and "Export anyway". Nothing else interrupts export.

### In-app AI (backend `ai` module)

- `buildAgentSystemPrompt` includes `PromptBrief(locale)`.
- After the agent's `patch_cv_content` tool runs, its tool result JSON includes `writingWarnings` for the text that
  changed (see Warnings cover changed text only), so the model can fix them in its next step. Proposal cards are
  unchanged.
- `BuildPrompt` (assist: rewrite bullet, tailor summary, and the other actions) includes the brief rules.
- `SynthesizeHeuristic` output (no-LLM fallback) must produce no `warning` findings and must not invent numbers: it
  uses placeholders such as `[X%]` where it currently writes made-up metrics ("35%", "99.95%", "2x") and drops
  "Spearheaded", "Results-driven", "Proven track record" (tested).
- The AI review system prompt includes the brief rules.

### MCP

- Server `Instructions` (in `internal/wiring/mcpserver/server.go`) keep the concurrency text and add the English brief
  rules plus: "Call get_writing_guidelines before writing CV text."
- New stateless, read-only tool `get_writing_guidelines` (input `language`, optional, `en` default, `vi` supported):
  returns the full rules text, the lexicon, and examples.
- `patch_document_content`, `update_document_content`, and `create_document` (resume only) return a `writingWarnings`
  array in their output after a successful write, covering changed text only. The write itself is never refused for wording. Their descriptions
  gain one sentence pointing at the guidelines tool and the warnings.
- Prompts `tailor_resume_to_jd` and `write_cover_letter` include the brief rules.
- `analyze_ats` output gains `writingFindings` (from the shared lint).

### Warnings cover changed text only (builder's call)

Write tools replace whole arrays, so linting "the patched fields" would report on bullets the user wrote and the AI
never touched, inviting the model to rewrite them against R6. `writingWarnings` therefore covers only text that changed:

- shared helper `LintChanges(before, after)` in the Go package (a TS twin is not needed in this part);
- a bullet counts as changed when its exact text is not among the bullets of the same entry (matched by entry `id`)
  before the write; every bullet of a new entry counts as changed;
- `personalInfo.summary` and `projects[].description` count as changed when their text differs;
- `create_document` treats everything as changed; `update_document_content` diffs against the stored content;
- `todo` findings are excluded (see Placeholders).

## Constraints

- Frontend: pure logic in `.ts` under `src/lib/` (the node test runner cannot load `.tsx`); `lib/` never imports
  `features/`; i18n parity across 6 locales; no visual change to existing PDF templates.
- Backend: Go module boundaries as today (`ai/domain` holds pure logic); no new dependencies needed.
- Lint must be fast enough to run on every keystroke for a two-page CV (target well under 5 ms in the browser).
- EzCV's own content must pass: every industry starter CV (`resume-presets.ts`), the sample data
  (`cv-workbench/lib/sample-data.ts`), and the role samples (`lib/role-samples`) produce zero `warning` findings.
  The handful of existing matches in that content are rewritten.

## Testing

- Shared parity fixtures (see above), run by TS and Go tests, covering each code, word boundaries, Vietnamese
  diacritics, opener-only-at-start, the Skills exclusion, and the education reduced rule set.
- TS: `lintCvContent` locations; `buildWritingRulesPrompt` contains every rule id; ATS scores unchanged for the same
  CV with and without buzzwords, while `writingFindings` differs; the three
  moved verbs no longer count as action verbs; all starter/sample CVs have zero warnings.
- Go: `LintChanges` reports only changed bullets (untouched user bullets with buzzwords are not reported); MCP write
  tools return `writingWarnings` and still succeed; `get_writing_guidelines` works unauthenticated;
  server instructions contain the brief rules; agent tool result includes warnings; heuristic fallback is clean.
- CI: export drift check covers the new JSON and fixtures.

## Left to the builder

- Exact chip wording and the one-line fixes per code (in all 6 locales), within the tone of existing hints.
- Whether the export step is a new script or an extension of `export-schemas.mjs`, as long as one CI step covers it.
- Internal structure of the Go package and the matching implementation, as long as the fixtures pass in both.
- Extending the seed lexicon with phrases of the same kind.
