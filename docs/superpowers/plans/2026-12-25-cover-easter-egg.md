# Cover Easter Egg Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put famous historical and folk-tale figures, told in a deadpan CV voice, on all 46 template covers, and give the editable sample CVs matching names.

**Architecture:** The 16 historical CVs are plain data in a new `src/lib/cover-samples/`, read only by the dev render script, which writes the static covers. The 8 folk-tale CVs replace the people in the existing `src/lib/role-samples/`, with new SVG portraits. The editable samples change identity fields only.

**Tech Stack:** TypeScript, Zod, `node --test`, `scripts/render-templates.mjs` (@formepdf, pdfjs, sharp), SVG portraits.

**Spec:** `docs/superpowers/specs/2026-12-25-cover-easter-egg-design.md`

## Global Constraints

- No UI change; template names, order, layout and colours stay.
- Nobody living or dead for less than 100 years; no photos of real people.
- Historical events and years are true; only the voice is a joke. No jokes about death, religion, gender or ethnicity.
- No joke in the editable sample CVs: only name, email, website and account names change.
- No "Vietnam" wording in template names, categories or ids.
- Covers are 640×906 webp; portraits are 256×256 PNG of at most 40 KB.
- Emails use `example.com`. Covers carry no website and no `profiles`.
- Input placeholders (`e.g. Alex Mercer`), `src/mocks/` and `scripts/fixtures/regression-cv.json` stay.
- Read `frontend/AGENTS.md` first. All commands run in `frontend/`.

## Review Focus

1. A long name or title in a narrow side column ("Wolfgang Amadeus Mozart" on `pikachu`) must wrap cleanly, not overlap or clip. Task 1 (length test), Task 2 (look at every cover).
2. Letters such as `ò` in "Niccolò" must draw in serif, sans and mono fonts. Task 2.
3. Dates that are not ISO ("51 BC", "Đời Hùng Vương thứ 6") must print as typed. Tasks 2 and 3.
4. A sample CV must not keep a stray handle or link of its old person. Task 4.
5. Cover jokes must not reach the browser bundle or a user's CV. Tasks 1 and 4.

---

### Task 1: The 16 historical CVs

**Files:**
- Create: `src/lib/cover-samples/types.ts`, `src/lib/cover-samples/index.ts`, and one file per figure id
- Test: `src/lib/cover-samples/__tests__/cover-samples.test.ts`

**Interfaces:**
- Produces:
  - `type CoverFigureId = 'leonardo' | 'ada' | 'babbage' | 'napoleon' | 'newton' | 'shakespeare' | 'nightingale' | 'darwin' | 'eiffel' | 'sun-tzu' | 'gutenberg' | 'machiavelli' | 'galileo' | 'michelangelo' | 'cleopatra' | 'mozart'`
  - `COVER_FIGURE: Readonly<Record<string, CoverFigureId>>`, template id to figure, exactly as in the spec's table
  - `createCoverCv(templateId: string): { title: string; templateId: string; designConfig: DesignConfig; content: CvContent }`, which throws on an unknown id

- [ ] **Step 1: Write the failing test**

```ts
const PLAIN = RESUME_TEMPLATES.filter((t) => t.category !== 'photo'); // from features/cv-workbench/lib/templates.ts

test('each cover without a photo has a figure, and each figure has two covers', () => {
  assert.deepEqual(Object.keys(COVER_FIGURE).sort(), PLAIN.map((t) => t.id).sort());
  const uses = Object.values(COVER_FIGURE);
  assert.equal(new Set(uses).size, 16);
  for (const f of new Set(uses)) assert.equal(uses.filter((x) => x === f).length, 2, f);
});
test('neighbours in the gallery are different people', () => {
  PLAIN.slice(1).forEach((t, i) => assert.notEqual(COVER_FIGURE[t.id], COVER_FIGURE[PLAIN[i].id], t.id));
});
test('the home page shows Leonardo, Ada and Newton', () => {
  assert.deepEqual(SHOWCASE.map((s) => COVER_FIGURE[s.id]), ['leonardo', 'ada', 'newton']);
});
for (const { id } of PLAIN) test(`cover CV of ${id} is valid and full`, () => {
  const cv = createCoverCv(id);
  const c = CvContentSchema.parse(cv.content);
  const spec = getTemplateSpec(id);
  assert.equal(cv.designConfig.documentLanguage, 'en');
  assert.equal(cv.designConfig.marginMm, spec.defaultMarginMm);
  assert.equal(cv.designConfig.fontSize, spec.defaultBaseFontSize);
  assert.match(c.personalInfo.email, /@example\.com$/);
  assert.equal(c.personalInfo.website ?? '', '');
  assert.equal(c.profiles?.length ?? 0, 0);
  assert.ok(c.personalInfo.title.length <= 60, 'title is short enough to read on a card');
  assert.ok(c.experience.length >= 3 && c.education.length >= 1 && c.skills.length >= 4);
});
test('no app code imports the cover CVs', () => {
  // walk src/, skip src/lib/cover-samples; no .ts/.tsx file may contain "cover-samples"
});
```

- [ ] **Step 2: Run it, expect failure** — `node --experimental-strip-types --test src/lib/cover-samples/__tests__/cover-samples.test.ts`; module not found.

- [ ] **Step 3: Write the data and `createCoverCv`.** Follow `createRoleSampleCv` in `src/lib/role-samples/index.ts` for ids and design config. Names and titles come word for word from the spec's table. Each CV has a summary, 3–4 jobs with 2–4 one-sentence bullets, education, 4–5 skills with `level` and `keywords`, and 1–2 awards or interests: enough to fill the cover. Build the bullets on these facts, and check each with a web search; drop a fact that two sources do not support:

| Figure | Facts to use |
|---|---|
| leonardo | Letter to Ludovico Sforza c. 1482, painting named last; Last Supper 1495–1498; bronze horse never cast; engineer to Cesare Borgia 1502–1503; Mona Lisa from 1503, never delivered ("1503 – Present") |
| ada | Notes on the Analytical Engine 1843, longer than the article they annotate; Note G, Bernoulli numbers; the machine was never built; taught by De Morgan |
| babbage | Difference Engine from 1822, £17,000 of public money, funding ended 1842; Analytical Engine from 1834; Lucasian Professor 1828–1839; campaign against street musicians |
| napoleon | First Consul 1799–1804; Emperor 1804–1814; Elba 1814–1815; the Hundred Days 1815; Civil Code 1804; École Militaire finished in one year |
| newton | Cambridge closed by plague 1665–1667; Principia 1687; Lucasian Professor 1669–1702; Warden, then Master of the Mint 1696–1727 |
| shakespeare | Lord Chamberlain's Men 1594–1603; King's Men from 1603; about 37 plays; surviving signatures spelled differently; Globe burned by a stage cannon 1613 |
| nightingale | Scutari 1854–1856; polar area diagram 1858; first woman in the Statistical Society; nursing school 1860 |
| darwin | Left medicine at Edinburgh 1827; Beagle 1831–1836, unpaid; eight years on barnacles 1846–1854; Origin 1859 |
| eiffel | Garabit viaduct; frame of the Statue of Liberty; tower 1887–1889 with a 20-year permit, kept for its radio antenna |
| sun-tzu | General of Wu, c. 512 BC by tradition; The Art of War, 13 chapters; winning without fighting |
| gutenberg | Pilgrim mirrors for a pilgrimage that was postponed, 1439; Bible c. 1455, about 180 copies; lost the press to his investor Fust, 1455 |
| machiavelli | Second Chancery of Florence 1498–1512; The Prince 1513, dedicated to the family that dismissed him; the comedy Mandragola |
| galileo | Telescope 1609; Jupiter's moons 1610, named after his patrons; at home from 1633; Two New Sciences 1638 |
| michelangelo | Pietà 1498–1499; David 1501–1504 from a block others gave up on; Sistine ceiling 1508–1512 and the poem "I am no painter"; St Peter's from 1546 |
| cleopatra | Reign 51–30 BC; Plutarch on her languages; first of her dynasty said to learn Egyptian |
| mozart | Composing at 5; European tour 1763–1766; left Salzburg service 1781; Don Giovanni overture finished just before the 1787 premiere; 600+ works |

- [ ] **Step 4: Run the test again, expect all pass.** Then `npm run typecheck`.
- [ ] **Step 5: Commit** — `feat(templates): CVs of 16 historical figures for the covers`

### Task 2: Render the 32 covers

**Files:**
- Modify: `scripts/render-templates.mjs` (`resolveIds`, `payloadFor`, usage text)
- Replace: 32 files in `public/templates/previews/`

**Interfaces:**
- Consumes: `COVER_FIGURE`, `createCoverCv` from Task 1
- Produces: `--ids cover-all`, the 32 ids; without `--payload` or `--role`, an id in `COVER_FIGURE` renders `createCoverCv(id)` with no avatar

- [ ] **Step 1: Extend the script** as above. `photo-all`, `--payload` and `--role` behave as before.
- [ ] **Step 2: Render to the scratch folder** — `npm run render:templates -- --ids cover-all --width 1280 --pages all --out <scratch>/covers`; 32 lines, no error.
- [ ] **Step 3: Look at every cover**, the `-p1.png` at full size and the webp scaled to 240px wide. Name and title are readable at 240px; nothing overlaps or clips; `ò` in Niccolò draws on `persian` and `corporate-clean`; "51 BC" prints as typed; at least two thirds of the page is filled. Fix the data, not the template, and render again.
- [ ] **Step 4: Render into place** — `npm run render:templates -- --ids cover-all --out public/templates/previews`, then `node --experimental-strip-types --test src/features/cv-workbench/lib/__tests__/photo-templates.test.ts`, expect pass.
- [ ] **Step 5: Commit** — `feat(templates): historical figures on the 32 covers without a photo`

### Task 3: The 8 folk-tale CVs, portraits and 14 covers

**Files:**
- Modify: the 8 profile files in `src/lib/role-samples/`, `src/lib/role-samples/index.ts` (`TEMPLATE_PREVIEW_ROLE`)
- Replace: 8 files in `scripts/avatars/`, their PNGs in `public/samples/avatars/`, 14 `photo-*.webp` covers
- Test: `src/lib/role-samples/__tests__/role-samples.test.ts`

**Interfaces:** the exports of `role-samples/index.ts` and the role ids stay as they are.

- [ ] **Step 1: Change the tests first.** Replace the `dd/mm/yyyy` match with `assert.ok(content.personalInfo.dateOfBirth?.trim(), 'birth date')`, and add:

```ts
test('each role is its folk-tale figure', () => {
  const names = SAMPLE_ROLES.map((r) => createRoleSampleCv(r).content.personalInfo.fullName);
  assert.deepEqual(names, ['Thằng Bờm', 'Mai An Tiêm', 'Tấm', 'Bà Nguyệt', 'Thạch Sanh', 'Ông Bụt', 'Lang Liêu', 'Thánh Gióng']);
});
test('covers follow the design, and neighbours are different people', () => {
  const photo = RESUME_TEMPLATES.filter((t) => t.category === 'photo');
  assert.deepEqual(photo.map((t) => TEMPLATE_PREVIEW_ROLE[t.id as PhotoTemplateId]), [
    'accounting', 'hr', 'marketing-content', 'it-helpdesk', 'sales', 'customer-service', 'it-helpdesk',
    'hr', 'sales', 'accounting', 'fresh-graduate', 'design', 'it-helpdesk', 'marketing-content',
  ]);
});
```

  The gallery's order is that of `RESUME_TEMPLATES`, not `PHOTO_TEMPLATES`: single, timeline, sage, navy, teal, elegant, band, blush, sunrise, burgundy, graduate, lavender, minimal, twotone.

- [ ] **Step 2: Run it, expect failure** on both new tests.
- [ ] **Step 3: Rewrite the profiles and `TEMPLATE_PREVIEW_ROLE`.** Titles and main jokes follow the spec's folk-tale table; the rest comes from the same tale, in natural Vietnamese. Keep at least 2 jobs, 1 education entry and 5–7 skills with levels. Dates may be words ("Đời Hùng Vương thứ 6"). CV titles stay serious (`CV Nhân viên kế toán`).
- [ ] **Step 4: Draw the 8 portraits** in the style of the present ones: 256×256 viewBox, flat shapes, plain background, no text. One clear sign each: Tấm a sparrow, Bà Nguyệt a red thread, Mai An Tiêm a watermelon, Thạch Sanh an axe, Bờm a palm-leaf fan, Bụt a white beard, Lang Liêu a square bánh chưng, Gióng a bamboo stalk. The head stays inside the centred circle that round photo frames cut. Run `npm run render:avatars`, look at all 8, and check each is at most 40 KB.
- [ ] **Step 5: Run the role-samples tests, expect pass.**
- [ ] **Step 6: Render and look** — `--ids photo-all --width 1280 --pages all --out <scratch>/photo`. Same checks as Task 2 Step 3, and the portrait's sign is visible in round and square frames. Then render to `public/templates/previews`.
- [ ] **Step 7: Commit** — `feat(templates): folk-tale figures and portraits on the photo covers`

### Task 4: Names in the editable sample CVs

**Files:**
- Modify: `src/lib/resume-presets.ts` (`createStarterCvForIndustry`), `src/lib/starter-cv-locales.ts`, `src/features/cv-workbench/lib/sample-data.ts`
- Test: `src/lib/__tests__/starter-identities.test.ts`

- [ ] **Step 1: Note the sample's ATS score** — `evaluateAtsCompliance(SAMPLE_CV_DATA).score`, the function `feature-bento.tsx` calls.
- [ ] **Step 2: Write the failing test**

```ts
const NAMES = {
  en: { tech: 'Ada Lovelace', business: 'Cleopatra', creative: 'Leonardo da Vinci', academic: 'Dr. Hippocrates, MD, MSc', general: 'Gustave Eiffel' },
  vi: { tech: 'Thạch Sanh', other: 'Mai An Tiêm' },
  ja: 'エイダ・ラブレス', ko: '에이다 러브레이스', 'zh-CN': '阿达·洛芙莱斯', 'zh-TW': '愛達·勒芙蕾絲',
};
const OLD = /mercer|minh ?-?quan|minh ?anh|minhanh|elena\.?(design|tran)|elenatran|hoang ?nam|jordan ?-?\.?taylor|thu ?ha|minjun|mingjun|quan\.nguyen/i;
// for all 5 industries × 6 languages: fullName equals NAMES; JSON.stringify(content) does not match OLD;
// email ends in example.com, .org, .jp or .kr; website is '' or on example.com
// SAMPLE_CV_DATA: fullName 'Ada Lovelace', no OLD match
```

- [ ] **Step 3: Run it, expect failure.**
- [ ] **Step 4: Change the identities.** Only `fullName`, `email`, `website`, `profiles[].username`/`url` and project links that held the old handle. Websites become `https://<handle>.example.com`; an empty one stays empty. Titles, summaries, jobs, skills and figures do not change: `git diff` shows no other line.
- [ ] **Step 5: Run the test, expect pass**, and check the score from Step 1 is unchanged.
- [ ] **Step 6: Full check** — run `npm run lint`, `npm run typecheck` and `npm test` side by side; all pass. Open `/`, `/templates` and the builder's template picker in the browser and see the new covers.
- [ ] **Step 7: Commit** — `feat(cv-builder): sample CVs carry the names of well-known figures`
