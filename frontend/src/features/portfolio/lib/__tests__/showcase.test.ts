import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { evaluateAtsCompliance } from '../../../cv-workbench/lib/ats-evaluator.ts';
import { SAMPLE_CV_DATA } from '../../../cv-workbench/lib/sample-data.ts';
import { RESUME_TEMPLATES } from '../../../cv-workbench/lib/templates.ts';
import { COVER_FIGURE } from '../../../../lib/cover-samples/index.ts';
import { EXAMPLE_MISSING_SKILLS, SHOWCASE } from '../showcase.ts';

const templates = SHOWCASE.map(({ id }) => {
  const template = RESUME_TEMPLATES.find((candidate) => candidate.id === id);
  assert.ok(template, `${id} is not in the catalog`);
  return template;
});

test('the hero leads with an ATS template and shows only ATS-friendly ones, none with a photo', () => {
  assert.equal(templates[0].category, 'ats-standard');
  for (const template of templates) {
    assert.equal(template.atsSafe, true, template.id);
    assert.notEqual(template.category, 'photo', template.id);
  }
});

test('every sheet has its preview file', () => {
  for (const { imageUrl } of templates) {
    assert.ok(existsSync(fileURLToPath(new URL(`../../../../../public${imageUrl}`, import.meta.url))), imageUrl);
  }
});

test('the example skills are what the analyzer reports missing from the CV on the sheets', () => {
  const ad = `We are hiring an architect who knows ${EXAMPLE_MISSING_SKILLS.join(', ')} and Kafka.`;
  const { missingKeywords } = evaluateAtsCompliance(SAMPLE_CV_DATA, ad);
  assert.deepEqual(
    [...missingKeywords].sort(),
    EXAMPLE_MISSING_SKILLS.map((skill) => skill.toLowerCase()).sort(),
  );
});

test('the home page shows Leonardo, Ada and Newton', () => {
  assert.deepEqual(SHOWCASE.map((s) => COVER_FIGURE[s.id]), ['leonardo', 'ada', 'newton']);
});
