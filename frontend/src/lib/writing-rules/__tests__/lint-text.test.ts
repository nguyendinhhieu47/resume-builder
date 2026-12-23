import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { lintText } from '../lint.ts';
import { SEVERITY_BY_CODE } from '../lexicon.ts';
import type { LintField, WritingFindingCode } from '../types.ts';

interface LintCase {
  name: string;
  field: LintField;
  text: string;
  expected: { code: WritingFindingCode; phrase: string }[];
}

const cases = JSON.parse(
  readFileSync(fileURLToPath(new URL('./fixtures/lint-cases.json', import.meta.url)), 'utf8'),
) as LintCase[];

const sortKey = (a: { code: string; phrase: string }, b: { code: string; phrase: string }) =>
  a.code.localeCompare(b.code) || a.phrase.localeCompare(b.phrase);

for (const c of cases) {
  test(c.name, () => {
    const got = lintText(c.text, c.field).map(({ code, phrase }) => ({ code, phrase })).sort(sortKey);
    assert.deepEqual(got, [...c.expected].sort(sortKey));
  });
}

test('severity follows SEVERITY_BY_CODE', () => {
  for (const c of cases) {
    for (const f of lintText(c.text, c.field)) assert.equal(f.severity, SEVERITY_BY_CODE[f.code], c.name);
  }
});
