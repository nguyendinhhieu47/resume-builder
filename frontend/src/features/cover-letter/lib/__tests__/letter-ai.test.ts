import assert from 'node:assert/strict';
import test from 'node:test';

import type { CoverLetterDetail } from '../../../../contracts/cover-letter.contract.ts';
import { resolveSourceImports } from '../../../../lib/workspace/__tests__/stub-browser.ts';

resolveSourceImports();
const { draftRequest, paragraphsFromAi } = await import('../letter-ai.ts');
const { createDefaultCoverLetterContent } = await import('../../../../lib/workspace/seed-data.ts');

const letterWith = (paragraphs: string[]) =>
  ({ content: { ...createDefaultCoverLetterContent(), paragraphs } }) as unknown as CoverLetterDetail;

test('a draft is built on what the person wrote, never on an earlier draft or the starting text', () => {
  const text = (paragraphs: string[], written: string[] = []) => draftRequest(letterWith(paragraphs), 'JD', written).text;
  assert.equal(text(['Tôi làm kế toán 5 năm.', 'Tôi thích số.']), 'Tôi làm kế toán 5 năm.\n\nTôi thích số.');
  assert.equal(text(['bản nháp 1', 'Tôi làm kế toán.', 'bản nháp 2'], ['bản nháp 1', 'bản nháp 2']), 'Tôi làm kế toán.');
  assert.equal(text(['bản nháp 1, tôi đã sửa'], ['bản nháp 1']), 'bản nháp 1, tôi đã sửa');
  assert.equal(text(createDefaultCoverLetterContent().paragraphs), '');
});

test('an answer of the built-in rules is not an AI’s', () => {
  assert.equal(paragraphsFromAi({ result: 'I am …', provider: 'builtin' }), null);
  assert.equal(paragraphsFromAi({ result: 'I am …', provider: 'builtin-ats-xyz' }), null);
  assert.deepEqual(paragraphsFromAi({ result: 'một\n\nhai', provider: 'gemini' }), ['một', 'hai']);
  assert.deepEqual(paragraphsFromAi({ provider: 'openai' }), []);
});
