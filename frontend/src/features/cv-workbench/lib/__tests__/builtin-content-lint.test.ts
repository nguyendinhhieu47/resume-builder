import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SUPPORTED_LOCALES } from '../../../../i18n/locales.ts';
import { createStarterCvForIndustry } from '../../../../lib/resume-presets.ts';
import { SAMPLE_ROLES, createRoleSampleCv } from '../../../../lib/role-samples/index.ts';
import { lintCvContent } from '../../../../lib/writing-rules/index.ts';
import { SAMPLE_CV_DATA } from '../sample-data.ts';
import { auditBulletPoint } from '../ats-evaluator.ts';

function warnings(content: unknown): string[] {
  return lintCvContent(content)
    .filter((f) => f.severity === 'warning')
    .map((f) => `${f.path}: ${f.code} "${f.phrase}"`);
}

test('industry starters have no wording warnings', () => {
  for (const industry of ['general', 'business', 'creative', 'tech', 'academic'] as const) {
    for (const lang of SUPPORTED_LOCALES) {
      assert.deepEqual(warnings(createStarterCvForIndustry(industry, lang).content), [], `${industry}/${lang}`);
    }
  }
});

test('sample data has no wording warnings', () => {
  assert.deepEqual(warnings(SAMPLE_CV_DATA.content), []);
});

test('role samples have no wording warnings', () => {
  for (const role of SAMPLE_ROLES) {
    assert.deepEqual(warnings(createRoleSampleCv(role).content), [], role);
  }
});

test('cliché verbs are no longer power verbs', () => {
  assert.equal(auditBulletPoint('Spearheaded X').hasActionVerb, false);
  assert.equal(auditBulletPoint('Led X').hasActionVerb, true);
});
