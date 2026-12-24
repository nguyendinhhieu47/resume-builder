import assert from 'node:assert/strict';
import test from 'node:test';

import type { CvDetail } from '@/contracts/cv.contract';

import { evaluateAtsCompliance, extractDomainKeywordsFromJd } from '../ats-evaluator.ts';
import { BLANK_CV } from '../cv-history-reducer.ts';
import { asWrittenInJd, containsTerm, jdMatch, MIN_JD_CHARS } from '../jd-keywords.ts';

const withContent = (patch: Partial<CvDetail['content']>): CvDetail => ({
  ...BLANK_CV,
  content: { ...BLANK_CV.content, ...patch },
});
const skills = (keywords: string[], hidden = false) => ({ name: 'Tools', category: 'General', keywords, hidden });

test('a term is found as a whole word only', () => {
  assert.equal(containsTerm('category: backend', 'go'), false);
  assert.equal(containsTerm('Go, Rust', 'go'), true);
  assert.equal(containsTerm('C++ and CI/CD', 'c++'), true);
  assert.equal(containsTerm('Tuyển dụng', 'tuy'), false);
  assert.equal(containsTerm('REST APIs', 'rest api'), true);
  assert.equal(containsTerm('one API', 'apis'), true);
});

test('a Latin term next to Korean or Japanese text is found, and a CJK term needs no spaces', () => {
  assert.equal(containsTerm('Java를 사용', 'java'), true);
  assert.equal(containsTerm('Java経験', 'java'), true);
  assert.equal(containsTerm('大規模分散システム構築', '分散システム'), true);
});

test('a Vietnamese post gives whole words, not the start of one', () => {
  const jd =
    'Tuyển dụng Kỹ sư Backend. Nghiên cứu công nghệ mới. Quy trình rõ ràng. Thành thạo Docker, MySQL. Chuyên cần, Nhiệt tình.';
  assert.deepEqual(extractDomainKeywordsFromJd(jd).sort(), ['backend', 'docker', 'mysql']);
});

test('words such as "You" and "The" are not keywords', () => {
  const found = extractDomainKeywordsFromJd('The role. You will join our team. Our stack: Java. And Kotlin.');
  assert.deepEqual(found.sort(), ['java', 'kotlin']);
});

test('only what the CV shows counts: not field names, hidden entries or the photo', () => {
  const jd = 'We need Go, SAP and Kafka for this position';
  const cv = withContent({
    personalInfo: { ...BLANK_CV.content.personalInfo, avatar: 'data:image/png;base64,AA/sap/AA' },
    skills: [skills(['Kafka'], true)],
  });
  assert.deepEqual(evaluateAtsCompliance(cv, jd).matchedKeywords, []);
  const shown = withContent({ skills: [skills(['Kafka', 'Go'])] });
  assert.deepEqual(evaluateAtsCompliance(shown, jd).matchedKeywords.sort(), ['go', 'kafka']);
});

test('a keyword is shown the way the post writes it', () => {
  assert.equal(asWrittenInJd('We use gRPC and Kafka', 'grpc'), 'gRPC');
  assert.equal(asWrittenInJd('Good Go skills', 'go'), 'Go');
  assert.equal(asWrittenInJd('no such word', 'redis'), 'redis');
});

test('each kind of job description has its own state', () => {
  const state = (jd: string) => jdMatch(jd, evaluateAtsCompliance(withContent({ skills: [skills(['Kafka'])] }), jd));
  assert.deepEqual(state(''), { state: 'empty' });
  assert.deepEqual(state('  \n '), { state: 'empty' });
  assert.deepEqual(state('Kafka'), { state: 'short' });
  assert.deepEqual(state('x'.repeat(MIN_JD_CHARS)), { state: 'short' });
  assert.deepEqual(state('Ищем бухгалтера с опытом работы от трех лет'), { state: 'noKeywords' });
  assert.deepEqual(state('We need Kafka, Redis and more'), {
    state: 'matched',
    matched: ['kafka'],
    missing: ['redis'],
    total: 2,
    rate: 50,
    status: 'attention',
    isCapped: false,
  });
});

test('a 50,000 character post is read in full within the keyword limit', () => {
  const filler = 'lorem ipsum dolor sit amet '.repeat(1850);
  const jd = `${filler} Kafka`;
  assert.ok(jd.length > 49_000);
  const result = evaluateAtsCompliance(withContent({ skills: [skills(['Kafka'])] }), jd);
  assert.deepEqual(result.matchedKeywords, ['kafka']);
});
