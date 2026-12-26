import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { SUPPORTED_LOCALES } from '../../../../i18n/locales.ts';
import { lintText } from '../../../../lib/writing-rules/index.ts';
import type { LintField } from '../../../../lib/writing-rules/types.ts';
import { countWords, isGoodLength } from '../word-count.ts';

type Tip = Record<string, string>;

const FIELDS: Record<string, LintField> = {
  basics: 'summary',
  experience: 'bullet',
  volunteer: 'bullet',
  projects: 'projectDescription',
  education: 'educationBullet',
};

for (const locale of SUPPORTED_LOCALES) {
  const file = new URL(`../../../../i18n/messages/${locale}/workbench.json`, import.meta.url);
  const tips: Record<string, Tip> = JSON.parse(readFileSync(file, 'utf8')).guide.tips;

  test(`${locale}: what the mascot shows as good passes the check of the writing`, () => {
    for (const [id, field] of Object.entries(FIELDS)) assert.deepEqual(lintText(tips[id].do, field), [], id);
    const words = countWords(tips.basics.do);
    assert.ok(isGoodLength(words), `${words} words`);
  });

  test(`${locale}: nothing in a tip looks like a blank to fill in`, () => {
    for (const [id, tip] of Object.entries(tips)) {
      for (const [key, text] of Object.entries(tip)) assert.doesNotMatch(text, /\[/, `${id}.${key}`);
    }
  });

  test(`${locale}: only the talk is in jest; examples do not address anybody`, () => {
    for (const [id, tip] of Object.entries(tips)) {
      assert.doesNotMatch(`${tip.do ?? ''}${tip.dont ?? ''}`, /\{/, id);
    }
  });
}
