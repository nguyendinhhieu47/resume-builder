import assert from 'node:assert/strict';
import test from 'node:test';

import type { CvDetail } from '@/contracts/cv.contract';

import { atsScoreStatus } from '../../../../lib/status-role.ts';
import { evaluateAtsCompliance, SCORE_WEIGHTS } from '../ats-evaluator.ts';
import { BLANK_CV } from '../cv-history-reducer.ts';
import { SAMPLE_CV_DATA } from '../sample-data.ts';

const withContact = (patch: Partial<CvDetail['content']['personalInfo']>): CvDetail => ({
  ...SAMPLE_CV_DATA,
  content: { ...SAMPLE_CV_DATA.content, personalInfo: { ...SAMPLE_CV_DATA.content.personalInfo, ...patch } },
});
const contact = (cv: CvDetail) => evaluateAtsCompliance(cv).breakdown.parseability;

test('the contact part counts the four fields and nothing else', () => {
  assert.equal(contact(SAMPLE_CV_DATA), 100);
  assert.equal(contact(withContact({ phone: '' })), 75);
  assert.equal(contact(withContact({ fullName: ' ', email: '' })), 50);
  assert.equal(contact(withContact({ fullName: '', email: '', phone: undefined, location: '' })), 0);
});

test('no contact part with a field missing is at the success level', () => {
  for (const field of ['fullName', 'email', 'phone', 'location'] as const) {
    assert.notEqual(atsScoreStatus(contact(withContact({ [field]: '' }))), 'success');
  }
});

test('an empty CV has nothing in any part, and so no score', () => {
  const { score, breakdown } = evaluateAtsCompliance(BLANK_CV);
  assert.deepEqual([breakdown.parseability, breakdown.xyzFormula, breakdown.keywordMatch, score], [0, 0, 0, 0]);
});

test('the score is the weighted sum of the parts shown', () => {
  for (const cv of [SAMPLE_CV_DATA, withContact({ email: '' }), BLANK_CV]) {
    const { score, breakdown } = evaluateAtsCompliance(cv);
    const sum =
      breakdown.parseability * SCORE_WEIGHTS.parseability +
      breakdown.xyzFormula * SCORE_WEIGHTS.xyzFormula +
      breakdown.keywordMatch * SCORE_WEIGHTS.keywordMatch;
    assert.equal(score, Math.round(sum));
  }
});

test('the score stored with the sample CV is the one computed for it', () => {
  assert.equal(SAMPLE_CV_DATA.atsScore, evaluateAtsCompliance(SAMPLE_CV_DATA).score);
});

/** What old or imported data can look like: the lists, or whole parts, are not there. */
const incomplete = (content: object): CvDetail => ({ ...BLANK_CV, content: content as CvDetail['content'] });
const JD = 'We need Kafka, Redis and Docker for this position';

test('entries without any of their lists are read as having none', () => {
  const cv = incomplete({
    personalInfo: { fullName: 'A' },
    experience: [{ company: 'C', position: 'P' }],
    projects: [{ name: 'Kafka tool' }],
    volunteer: [{ organization: 'O' }],
    skills: [{ name: 'Docker' }],
    languages: [{}],
  });
  const result = evaluateAtsCompliance(cv, JD);
  assert.equal(result.totalBullets, 0);
  assert.equal(result.breakdown.parseability, 25);
  assert.deepEqual(result.matchedKeywords.sort(), ['docker', 'kafka']);
});

test('a CV without any list, or with null for them, scores like an empty one', () => {
  const empty = evaluateAtsCompliance(BLANK_CV, JD);
  const names = ['experience', 'projects', 'volunteer', 'skills', 'languages'];
  assert.deepEqual(evaluateAtsCompliance(incomplete({ personalInfo: {} }), JD), empty);
  assert.deepEqual(evaluateAtsCompliance(incomplete({}), JD), empty);
  const nulls = Object.fromEntries(names.map((name) => [name, null]));
  assert.deepEqual(evaluateAtsCompliance(incomplete({ personalInfo: {}, ...nulls }), JD), empty);
  const listsOfNull = { experience: [{ highlights: null }], projects: [{ highlights: [null, 'Led 3 teams'] }] };
  assert.equal(evaluateAtsCompliance(incomplete({ personalInfo: {}, ...listsOfNull })).totalBullets, 1);
});
