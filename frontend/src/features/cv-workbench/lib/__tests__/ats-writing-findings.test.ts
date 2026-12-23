import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CvDetail } from '../../../../contracts/cv.contract.ts';
import { SAMPLE_CV_DATA } from '../sample-data.ts';
import { evaluateAtsCompliance } from '../ats-evaluator.ts';

function withBullet(text: string): CvDetail {
  const cv = structuredClone(SAMPLE_CV_DATA);
  cv.content.experience[0].highlights[0] = text;
  return cv;
}

test('score is unaffected by wording', () => {
  const clean = evaluateAtsCompliance(withBullet('Led team of 5'));
  const wordy = evaluateAtsCompliance(withBullet('Led team of 5, năng động'));
  assert.equal(wordy.score, clean.score);
  assert.equal(wordy.overallScore, clean.overallScore);
  assert.deepEqual(wordy.breakdown, clean.breakdown);
  assert.deepEqual(clean.writingFindings, []);
  assert.deepEqual(wordy.writingFindings.map((f) => f.code), ['buzzword']);
  assert.deepEqual(
    wordy.suggestionCodes.find((s) => s.code === 'wordingIssues'),
    { code: 'wordingIssues', count: 1 },
  );
});

test('info and todo do not count', () => {
  const result = evaluateAtsCompliance(withBullet('Led a seamless rollout to [X%] of stores'));
  assert.equal(result.suggestionCodes.some((s) => s.code === 'wordingIssues'), false);
  assert.deepEqual(result.writingFindings.map((f) => f.code).sort(), ['aiCliche', 'placeholder']);
});
