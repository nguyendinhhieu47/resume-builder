import assert from 'node:assert/strict';
import test from 'node:test';

import type { CvDetail } from '@/contracts/cv.contract';

import { evaluateAtsCompliance } from '../ats-evaluator.ts';
import { checkIssues, excerpt } from '../check-issues.ts';
import { BLANK_CV } from '../cv-history-reducer.ts';

const cvWith = (highlights: string[]): CvDetail => ({
  ...BLANK_CV,
  content: {
    ...BLANK_CV.content,
    personalInfo: { ...BLANK_CV.content.personalInfo, fullName: 'A', email: 'a@b.c', summary: 'Text' },
    experience: [
      { id: 'e', company: 'C', position: 'P', startDate: '', endDate: null, isCurrentRole: true, hidden: false, highlights },
    ],
  },
});
const codes = (cv: CvDetail, jd?: string) => checkIssues(evaluateAtsCompliance(cv, jd)).map((issue) => issue.code);

test('an empty CV is told what is missing, once each', () => {
  assert.deepEqual(codes(BLANK_CV), [
    'missingName', 'missingEmail', 'missingPhone', 'missingLocation', 'noBullets', 'lowSkills', 'missingSummary',
  ]);
});

test('bullets without a number are counted and quoted', () => {
  const issues = checkIssues(evaluateAtsCompliance(cvWith(['Led a team', 'Built an app', 'Reduced cost by 30%'])));
  const metrics = issues.find((issue) => issue.code === 'lowMetrics');
  assert.deepEqual(metrics, { code: 'lowMetrics', ratio: 33, bullets: ['Led a team', 'Built an app'] });
  assert.equal(issues.some((issue) => issue.code === 'lowActionVerbs'), false);
});

test('all missing keywords are listed, not only the first five', () => {
  const issues = checkIssues(
    evaluateAtsCompliance(cvWith(['Led 3 teams']), 'Kafka, Redis, Docker, Kubernetes, Terraform, GraphQL, MySQL'),
  );
  const missing = issues.find((issue) => issue.code === 'missingJdKeywords');
  assert.equal(missing?.code === 'missingJdKeywords' && missing.keywords.length, 7);
});

test('a long bullet is cut at a word, and a short one is left alone', () => {
  assert.equal(excerpt('  Led a   team '), 'Led a team');
  assert.equal(excerpt('Led the whole team', 12), 'Led the…');
  assert.equal(excerpt('負'.repeat(20), 10), `${'負'.repeat(10)}…`);
});

test('whatever takes a point off the contact part is listed, so "nothing left to fix" is true', () => {
  const contact = { fullName: 'A', email: 'a@b.c', phone: '1', location: 'X' };
  for (const [field, code] of [
    ['fullName', 'missingName'],
    ['email', 'missingEmail'],
    ['phone', 'missingPhone'],
    ['location', 'missingLocation'],
  ] as const) {
    const cv = cvWith(['Led 3 teams']);
    cv.content.personalInfo = { ...cv.content.personalInfo, ...contact, [field]: ' ' };
    const found = codes(cv).filter((issue) => issue !== 'lowSkills');
    assert.deepEqual(found, [code]);
  }
});
