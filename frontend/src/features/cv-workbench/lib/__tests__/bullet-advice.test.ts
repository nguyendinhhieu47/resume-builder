import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { SUPPORTED_LOCALES } from '../../../../i18n/locales.ts';
import { getIndustryCopy, INDUSTRY_PRESET_IDS } from '../../../../lib/resume-presets.ts';
import { bulletAdvice } from '../bullet-advice.ts';

test('an empty bullet gets no advice', () => {
  assert.equal(bulletAdvice('  '), null);
});

test('says what the audit found', () => {
  assert.deepEqual(bulletAdvice('Tối ưu quy trình, giảm 35% thời gian'), { result: 'strong', needsVerb: false });
  assert.deepEqual(bulletAdvice('Kinh nghiệm 3 năm'), { result: 'metric', needsVerb: true });
  assert.deepEqual(bulletAdvice('Xây dựng hệ thống thanh toán'), { result: 'needsMetric', needsVerb: false });
  assert.deepEqual(bulletAdvice('Kỹ năng giao tiếp tốt'), { result: 'needsMetric', needsVerb: true });
});

/** Without the "e.g." in front. */
const example = (placeholder: string) => placeholder.replace(/^(?:e\.g\.|Ví dụ:|例如：|例：|예:)\s*/, '');

for (const locale of SUPPORTED_LOCALES) {
  const file = new URL(`../../../../i18n/messages/${locale}/workbench.json`, import.meta.url);
  const { experience, volunteer } = JSON.parse(fs.readFileSync(file, 'utf8'));

  test(`${locale}: the verbs that the advice recommends pass the check`, () => {
    assert.ok(experience.advice.needsVerb.includes('{verbs}'));
    const verbs: string[] = experience.advice.verbs.split(/\s*[,、]\s*|\sor\s/);
    assert.ok(verbs.length > 1);
    for (const verb of verbs) assert.equal(bulletAdvice(verb)?.needsVerb, false, verb);
  });

  test(`${locale}: the examples in the empty fields get no advice`, () => {
    assert.equal(bulletAdvice(example(volunteer.highlightPlaceholder))?.needsVerb, false);
    const examples: string[] = [
      experience.bulletPlaceholder,
      ...INDUSTRY_PRESET_IDS.map((id) => getIndustryCopy(id, locale).projectBulletPlaceholder),
    ];
    for (const text of examples) {
      assert.deepEqual(bulletAdvice(example(text)), { result: 'strong', needsVerb: false }, text);
    }
  });
}
