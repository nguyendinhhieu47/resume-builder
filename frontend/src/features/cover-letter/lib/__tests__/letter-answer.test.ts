import assert from 'node:assert/strict';
import test from 'node:test';

import { readDraft } from '../letter-answer.ts';

const failure = { code: 'AI_FAILED', resumesAt: null, credit: 'returned' as const, seen: null };

test('nothing changes in the letter when the AI failed or wrote nothing', () => {
  assert.equal(readDraft({ ok: false, failure }), null);
  for (const result of [undefined, null, 7, '', ' \n\n ']) assert.equal(readDraft({ ok: true, data: { result } }), null);
});

test('a draft is its paragraphs, and whether the job post was read in part', () => {
  const data = { result: 'Một.\n\nHai.' };
  assert.deepEqual(readDraft({ ok: true, data }), { paragraphs: ['Một.', 'Hai.'], isShortened: false });
  assert.equal(readDraft({ ok: true, data: { ...data, notices: ['INPUT_SHORTENED'] } })?.isShortened, true);
});
