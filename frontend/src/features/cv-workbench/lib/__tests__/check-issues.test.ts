import assert from 'node:assert/strict';
import test from 'node:test';

import type { CvDetail } from '@/contracts/cv.contract';
import { atsScoreStatus } from '../../../../lib/status-role.ts';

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

/** Ten bullets, `verbs` with an action verb and `figures` with a figure, and `skills` skills. */
const gridCv = (verbs: number, figures: number, skills: number): CvDetail => {
  const cv = cvWith(
    Array.from({ length: 10 }, (_, i) => `${i < verbs ? 'Quản lý' : 'Công việc'} ${i < figures ? '30% ngân sách' : 'ngân sách'}`),
  );
  cv.content.personalInfo = { ...cv.content.personalInfo, phone: '1', location: 'X' };
  cv.content.skills = Array.from({ length: skills }, (_, i) => ({ id: `s${i}`, name: `S${i}`, category: '', keywords: [], hidden: false }));
  return cv;
};

test('where the documents page asks for more, the check says what to do', () => {
  let below = 0;
  for (let verbs = 0; verbs <= 10; verbs++) {
    for (let figures = 0; figures <= 10; figures++) {
      for (let skills = 7; skills <= 15; skills++) {
        const result = evaluateAtsCompliance(gridCv(verbs, figures, skills));
        // The rule of the documents page (dashboard/lib/document-status.ts).
        if (atsScoreStatus(result.score) === 'success') continue;
        below += 1;
        assert.notDeepEqual(checkIssues(result), [], `${verbs}/${figures}/${skills}: ${result.score}`);
      }
    }
  }
  assert.ok(below > 100);
});

test('what still raises the score comes with the points it really brings', () => {
  const result = evaluateAtsCompliance(gridCv(8, 6, 9));
  const issues = checkIssues(result);
  assert.deepEqual(issues.map(({ code }) => code), ['lowActionVerbs', 'lowMetrics', 'moreSkills']);
  const after = { lowActionVerbs: gridCv(10, 6, 9), lowMetrics: gridCv(8, 10, 9), moreSkills: gridCv(8, 6, 15) };
  for (const issue of issues) {
    const better = evaluateAtsCompliance(after[issue.code as keyof typeof after]);
    assert.equal('points' in issue && issue.points, better.score - result.score, issue.code);
  }
  assert.equal(issues[2].code === 'moreSkills' && issues[2].count, 6);
});

test('the points are right with a job description as well', () => {
  const jd = `Quản lý ngân sách, S1. ${'Yêu cầu công việc rõ ràng. '.repeat(4)}`;
  const result = evaluateAtsCompliance(gridCv(8, 6, 9), jd);
  const skills = checkIssues({ ...result, score: 80, suggestionCodes: [] }).find(({ code }) => code === 'moreSkills');
  assert.ok(skills && 'points' in skills);
  assert.equal(skills.points, evaluateAtsCompliance(gridCv(8, 6, 15), jd).score - result.score);
});

test('a missing summary costs no points, so what does is listed with it', () => {
  const cv = gridCv(8, 6, 9);
  cv.content.personalInfo.summary = '';
  assert.deepEqual(codes(cv), ['missingSummary', 'lowActionVerbs', 'lowMetrics', 'moreSkills']);
});

test('a good score with nothing listed stays that way', () => {
  assert.deepEqual(codes(gridCv(10, 9, 14)), []);
});

test('wording comes last, hides nothing that moves the score, and leaves hidden entries out', () => {
  const plain = codes(cvWith(['Led a team', 'Built an app']));
  const wordy = cvWith(['Led a team', 'Built an app, năng động']);
  assert.deepEqual(codes(wordy), [...plain, 'wordingIssues']);
  const issue = checkIssues(evaluateAtsCompliance(wordy)).at(-1);
  assert.deepEqual(issue, {
    code: 'wordingIssues',
    section: 'experience',
    items: [{ phrase: 'năng động', path: 'experience[0].highlights[1]' }],
  });

  // The path still counts the hidden entry in front, as it names a place in the CV itself.
  const [shown] = wordy.content.experience;
  wordy.content.experience = [{ ...shown, id: 'h', hidden: true }, shown];
  const [only, ...others] = evaluateAtsCompliance(wordy).writingFindings;
  assert.equal(only.path, 'experience[1].highlights[1]');
  assert.equal(others.length, 0);
});
