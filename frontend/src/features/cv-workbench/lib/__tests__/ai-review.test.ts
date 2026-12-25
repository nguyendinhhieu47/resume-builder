import assert from 'node:assert/strict';
import test from 'node:test';

import { recordDocumentMoves } from '../../../../lib/workspace/document-moves.ts';
import { withBrowser } from '../../../../lib/workspace/__tests__/browser-env.ts';
import { BLANK_CV } from '../cv-history-reducer.ts';
import type { WorkOwner } from '../../../../lib/workspace/work-owner.ts';
import { createReviewStore, isReviewOutdated, parseReview, ReviewRefusal, type ReviewInput } from '../ai-review.ts';

const raw = {
  mode: 'hybrid',
  provider: 'openai',
  atsScore: 70,
  aiScore: 80,
  combinedScore: 76,
  summary: 'Good',
  strengths: ['Clear'],
  issues: [{ id: 'x', severity: 'high', category: 'impact', section: 'experience', title: 'T', message: 'M', fixPrompt: 'F' }],
  ats: { score: 70, totalBullets: 1, metricBullets: 1, matchedKeywords: [], missingKeywords: [], recommendations: [] },
};
const input: ReviewInput = { content: BLANK_CV.content, targetJd: '', provider: 'openai' };

const personOf = (prefix: string, isGuest = false) =>
  ({ isGuest, scope: () => ({ kind: 'user', prefix, storage: null }) }) as unknown as WorkOwner;
const ann = personOf('ann');
const bob = personOf('bob');

/** A server that answers when told to. */
function deferredSend() {
  const calls: Array<{ resolve: (value: unknown) => void; reject: (reason: unknown) => void }> = [];
  const send = () => new Promise<unknown>((resolve, reject) => calls.push({ resolve, reject }));
  return { send, calls };
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

test('an unknown severity from the AI is a suggestion, not a failure', () => {
  assert.equal(parseReview(raw).issues[0].severity, 'suggestion');
  assert.throws(() => parseReview({ mode: 'hybrid' }));
});

test('the answer is kept for its CV, also when nobody is looking', async () => {
  const { send, calls } = deferredSend();
  const store = createReviewStore();
  store.run('cv-1', ann, input, send);
  assert.equal(store.get('cv-1', ann)?.isRunning, true);
  calls[0].resolve(raw);
  await settled();
  assert.equal(store.get('cv-1', ann)?.isRunning, false);
  assert.equal(store.get('cv-1', ann)?.review?.aiScore, 80);
  assert.equal(store.get('cv-2', ann), undefined);
});

test('a second press while the AI reads asks once', () => {
  const { send, calls } = deferredSend();
  const store = createReviewStore();
  store.run('cv-1', ann, input, send);
  store.run('cv-1', ann, input, send);
  assert.equal(calls.length, 1);
});

test('a failure keeps the earlier review and says so', async () => {
  const { send, calls } = deferredSend();
  const store = createReviewStore();
  store.run('cv-1', ann, input, send);
  calls[0].resolve(raw);
  await settled();
  store.run('cv-1', ann, input, send);
  assert.equal(store.get('cv-1', ann)?.review?.aiScore, 80);
  calls[1].reject(new Error('offline'));
  await settled();
  assert.equal(store.get('cv-1', ann)?.hasFailed, true);
  assert.equal(store.get('cv-1', ann)?.review?.aiScore, 80);
});

test('why it was refused is kept with the AI that refused, until the next press', async () => {
  const { send, calls } = deferredSend();
  const store = createReviewStore();
  const failure = { code: 'CREDITS_EXHAUSTED', provider: 'ezcv' as const, resumesAt: null, credit: 'none' as const, seen: null };
  store.run('cv-1', ann, { ...input, provider: 'ezcv' }, send);
  calls[0].reject(new ReviewRefusal(failure));
  await settled();
  assert.deepEqual(store.get('cv-1', ann)?.failure, failure);
  store.run('cv-1', ann, input, send);
  assert.equal(store.get('cv-1', ann)?.failure, undefined);
});

test('a credit that is being looked up is settled while nobody is looking, and only for that press', async () => {
  const { send, calls } = deferredSend();
  const store = createReviewStore();
  const failure = { code: 'OFFLINE', provider: 'ezcv' as const, resumesAt: null, credit: 'checking' as const, seen: null };
  const ezcv: ReviewInput = { ...input, provider: 'ezcv' };
  let found: (credit: 'returned') => void = () => {};
  const refused = () => new ReviewRefusal(failure, new Promise((resolve) => (found = resolve)));
  store.run('cv-1', ann, ezcv, send);
  calls[0].reject(refused());
  await settled();
  assert.equal(store.get('cv-1', ann)?.failure?.credit, 'checking');
  found('returned');
  await settled();
  assert.deepEqual(store.get('cv-1', ann), { isRunning: false, hasFailed: true, failure: { ...failure, credit: 'returned' } });

  store.run('cv-1', ann, ezcv, send);
  calls[1].reject(refused());
  await settled();
  store.run('cv-1', ann, ezcv, send);
  found('returned');
  await settled();
  assert.deepEqual([store.get('cv-1', ann)?.isRunning, store.get('cv-1', ann)?.failure], [true, undefined]);
});

test('an answer that is not a review says what became of its credit', async () => {
  for (const [answer, credit] of [[{ credit: 'spent' }, 'spent'], [{ credit: 'returned' }, 'returned'], [null, 'unknown']] as const) {
    const store = createReviewStore();
    store.run('cv-1', ann, { ...input, provider: 'ezcv' }, async () => answer);
    await settled();
    const entry = store.get('cv-1', ann);
    assert.deepEqual([entry?.hasFailed, entry?.failure?.code, entry?.failure?.credit], [true, 'UNEXPECTED_ANSWER', credit]);
  }
  const own = createReviewStore();
  own.run('cv-1', ann, input, async () => ({}));
  await settled();
  assert.equal(own.get('cv-1', ann)?.failure?.credit, undefined);
});

test('an answer that arrives after signing out is dropped', async () => {
  const { send, calls } = deferredSend();
  const store = createReviewStore();
  store.run('cv-1', ann, input, send);
  store.clear();
  calls[0].resolve(raw);
  await settled();
  assert.equal(store.get('cv-1', ann), undefined);
});

test('a review is seen by the person who asked, not by the next one with the same CV id', async () => {
  const { send, calls } = deferredSend();
  const store = createReviewStore();
  store.run('cv-1', ann, input, send);
  assert.equal(store.get('cv-1', bob), undefined);
  store.run('cv-1', bob, input, send);
  calls[0].resolve(raw);
  await settled();
  assert.deepEqual([store.get('cv-1', bob)?.isRunning, store.get('cv-1', bob)?.review], [true, undefined]);
  assert.equal(store.get('cv-1', ann)?.review?.aiScore, 80);
  // Opened again by the same person.
  assert.equal(store.get('cv-1', personOf('ann'))?.review?.aiScore, 80);
});

test('when a guest starts anew, the answer an account waits for still comes', async () => {
  const { send, calls } = deferredSend();
  const store = createReviewStore();
  const guest = personOf('guest', true);
  store.run('cv-1', ann, input, send);
  store.run('cv-2', guest, input, send);
  store.clear((owner) => owner.isGuest);
  for (const call of calls) call.resolve(raw);
  await settled();
  assert.equal(store.get('cv-1', ann)?.review?.aiScore, 80);
  assert.equal(store.get('cv-2', guest), undefined);
});

test('the answer is found when asking gave the CV its first id on the server', async () => {
  await withBrowser('', async () => {
    const { send, calls } = deferredSend();
    const store = createReviewStore();
    store.run('review-old', ann, input, send);
    recordDocumentMoves([{ id: 'review-old', to: 'review-new', updatedAt: null }]);
    calls[0].resolve(raw);
    await settled();
    assert.equal(store.get('review-new', ann)?.review?.aiScore, 80);
  });
});

test('a review is outdated when the CV or the post says something else', () => {
  const copy = structuredClone(input.content);
  assert.equal(isReviewOutdated(input, copy, ''), false);
  assert.equal(isReviewOutdated(input, copy, 'new post'), true);
  copy.personalInfo.fullName = 'B';
  assert.equal(isReviewOutdated(input, copy, ''), true);
});
