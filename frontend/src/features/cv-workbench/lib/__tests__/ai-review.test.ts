import assert from 'node:assert/strict';
import test from 'node:test';

import { BLANK_CV } from '../cv-history-reducer.ts';
import { createReviewStore, isReviewOutdated, parseReview, type ReviewInput } from '../ai-review.ts';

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
  store.run('cv-1', input, send);
  assert.equal(store.get('cv-1')?.isRunning, true);
  calls[0].resolve(raw);
  await settled();
  assert.equal(store.get('cv-1')?.isRunning, false);
  assert.equal(store.get('cv-1')?.review?.aiScore, 80);
  assert.equal(store.get('cv-2'), undefined);
});

test('a second press while the AI reads asks once', () => {
  const { send, calls } = deferredSend();
  const store = createReviewStore();
  store.run('cv-1', input, send);
  store.run('cv-1', input, send);
  assert.equal(calls.length, 1);
});

test('a failure keeps the earlier review and says so', async () => {
  const { send, calls } = deferredSend();
  const store = createReviewStore();
  store.run('cv-1', input, send);
  calls[0].resolve(raw);
  await settled();
  store.run('cv-1', input, send);
  assert.equal(store.get('cv-1')?.review?.aiScore, 80);
  calls[1].reject(new Error('offline'));
  await settled();
  assert.equal(store.get('cv-1')?.hasFailed, true);
  assert.equal(store.get('cv-1')?.review?.aiScore, 80);
});

test('an answer that arrives after signing out is dropped', async () => {
  const { send, calls } = deferredSend();
  const store = createReviewStore();
  store.run('cv-1', input, send);
  store.clear();
  calls[0].resolve(raw);
  await settled();
  assert.equal(store.get('cv-1'), undefined);
});

test('a review is outdated when the CV or the post says something else', () => {
  const copy = structuredClone(input.content);
  assert.equal(isReviewOutdated(input, copy, ''), false);
  assert.equal(isReviewOutdated(input, copy, 'new post'), true);
  copy.personalInfo.fullName = 'B';
  assert.equal(isReviewOutdated(input, copy, ''), true);
});
