import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CvContentSchema, DesignConfigSchema } from '../../../contracts/cv.contract.ts';
import { RESUME_TEMPLATES } from '../../../features/cv-workbench/lib/templates.ts';
import { SHOWCASE } from '../../../features/portfolio/lib/showcase.ts';
import { getTemplateSpec } from '../../pdf-engine/template-specs.ts';
import { COVER_FIGURE, createCoverCv } from '../index.ts';

const PLAIN = RESUME_TEMPLATES.filter((t) => t.category !== 'photo');

test('each cover without a photo has a figure, and each figure has two covers', () => {
  assert.deepEqual(Object.keys(COVER_FIGURE).sort(), PLAIN.map((t) => t.id).sort());
  const uses = Object.values(COVER_FIGURE);
  assert.equal(new Set(uses).size, 16);
  for (const figure of new Set(uses)) assert.equal(uses.filter((x) => x === figure).length, 2, figure);
});

test('neighbours in the gallery are different people', () => {
  PLAIN.slice(1).forEach((t, i) => assert.notEqual(COVER_FIGURE[t.id], COVER_FIGURE[PLAIN[i].id], t.id));
});

test('the home page shows Leonardo, Ada and Newton', () => {
  assert.deepEqual(SHOWCASE.map((s) => COVER_FIGURE[s.id]), ['leonardo', 'ada', 'newton']);
});

for (const { id } of PLAIN) {
  test(`cover CV of ${id} is valid and full`, () => {
    const cv = createCoverCv(id);
    const content = CvContentSchema.parse(cv.content);
    DesignConfigSchema.parse(cv.designConfig);
    const spec = getTemplateSpec(id);
    assert.equal(cv.templateId, id);
    assert.equal(cv.designConfig.documentLanguage, 'en');
    assert.equal(cv.designConfig.marginMm, spec.defaultMarginMm);
    assert.equal(cv.designConfig.fontSize, spec.defaultBaseFontSize);
    assert.match(content.personalInfo.email, /@example\.com$/);
    assert.equal(content.personalInfo.website ?? '', '');
    assert.equal(content.profiles?.length ?? 0, 0);
    assert.ok(content.personalInfo.title.length <= 60, 'title is short enough to read on a card');
    assert.ok(content.experience.length >= 3, 'three jobs');
    assert.ok(content.education.length >= 1, 'education');
    assert.ok(content.skills.length >= 4, 'four skills');
  });
}

test('an unknown template has no cover CV', () => {
  assert.throws(() => createCoverCv('photo-sage'), /photo-sage/);
});

test('no app code imports the cover CVs', () => {
  const src = fileURLToPath(new URL('../../../', import.meta.url));
  const own = join('lib', 'cover-samples') + sep;
  const users = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !file.startsWith(own))
    .filter((file) => readFileSync(join(src, file), 'utf8').includes('cover-samples'));
  assert.deepEqual(users, []);
});
