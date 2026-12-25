import assert from 'node:assert/strict';
import test from 'node:test';

import type { CoverLetterDetail } from '../../../../contracts/cover-letter.contract.ts';
import { resolveSourceImports } from '../../../../lib/workspace/__tests__/stub-browser.ts';

resolveSourceImports();
const { draftRequest, readDraft } = await import('../letter-ai.ts');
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

const failure = { code: 'AI_FAILED', provider: 'ezcv' as const, resumesAt: null, credit: 'returned' as const, seen: null };

test('nothing changes in the letter when the AI failed or wrote nothing', () => {
  assert.equal(readDraft({ ok: false, failure }), null);
  for (const result of [undefined, null, 7, '', ' \n\n ']) assert.equal(readDraft({ ok: true, data: { result } }), null);
});

test('a draft is its paragraphs, and whether the job post was read in part', () => {
  const data = { result: 'Một.\n\nHai.' };
  assert.deepEqual(readDraft({ ok: true, data }), { paragraphs: ['Một.', 'Hai.'], isShortened: false });
  assert.equal(readDraft({ ok: true, data: { ...data, notices: ['INPUT_SHORTENED'] } })?.isShortened, true);
});
