import assert from 'node:assert/strict';
import test from 'node:test';

import type { CvDetail } from '@/contracts/cv.contract';

import { evaluateAtsCompliance, extractDomainKeywordsFromJd } from '../ats-evaluator.ts';
import { BLANK_CV } from '../cv-history-reducer.ts';
import { cvText, jdMatch, MIN_JD_CHARS } from '../jd-keywords.ts';
import { asWrittenInJd, containsTerm } from '../term-match.ts';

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

test('a part of a longer skill is not a skill of its own', () => {
  assert.deepEqual(extractDomainKeywordsFromJd('Excel, Power BI, Google Ads. Power BI dashboards.').sort(), ['excel', 'google ads', 'power bi']);
  assert.deepEqual(extractDomainKeywordsFromJd('Biết power bi. Báo cáo bằng power bi.').sort(), ['power bi']);
  // Unless it also stands alone.
  assert.ok(extractDomainKeywordsFromJd('Google Ads. Partner of Google.').includes('google'));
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

test('a version number or a JS ending does not make another skill, whichever side has it', () => {
  const same = [
    ['ReactJS', 'react'], ['React.js', 'react'], ['React', 'reactjs'], ['React 18', 'react'], ['AngularJS', 'angular'],
    ['Angular', 'angularjs'], ['VueJS', 'vue.js'], ['NodeJS', 'node.js'], ['Node.js', 'nodejs'], ['HTML5', 'html'],
    ['HTML', 'html5'], ['CSS3', 'css'], ['CSS', 'css3'], ['Python3', 'python'], ['Python', 'python3'], ['Java8', 'java'],
    ['C++17', 'c++'], ['Excel2016', 'excel'], ['IELTS7.0', 'ielts'], ['Go1.22', 'go'],
    ['MySQL', 'sql'], ['PostgreSQL', 'sql'], ['SQL Server', 'sql'], ['Postgres', 'postgresql'], ['PostgreSQL', 'postgres'],
    ['K8s', 'kubernetes'], ['Golang', 'go'], ['Go', 'golang'], ['JS', 'javascript'],
    ['C#', 'c#'], ['ASP.NET Core', '.net'], ['.NET 8', '.net'], ['C#/.NET', '.net'],
  ];
  assert.deepEqual(same.filter(([cv, term]) => !containsTerm(cv, term)), []);
});

test('skills that only look alike stay apart', () => {
  const different = [
    ['JavaScript', 'java'], ['Java', 'javascript'], ['category', 'go'], ['It goes on', 'go'], ['140 nodes', 'node.js'],
    ['next quarter', 'next.js'], ['SQL', 'mysql'], ['Enterprise', 'erp'], ['MongoDB', 'go'], ['C++', 'c#'],
    ['internet', '.net'], ['Net profit', '.net'], ['S3', 'sap'], ['Reaction', 'react'],
  ];
  assert.deepEqual(different.filter(([cv, term]) => containsTerm(cv, term)), []);
});

test('a CV that spells its skills another way matches the post', () => {
  const cv = withContent({
    skills: [skills(['ReactJS', 'AngularJS', 'HTML5', 'CSS3', 'MySQL', 'Python3', 'Java8', 'C++17', 'Postgres'])],
  });
  const jd = 'Requirements: React, Angular, HTML, CSS, SQL, Python, Java, C++, PostgreSQL';
  const { matchedKeywords, missingKeywords } = evaluateAtsCompliance(cv, jd);
  assert.deepEqual(missingKeywords, []);
  assert.equal(matchedKeywords.length, 9);
});

test('one skill under two names is one keyword', () => {
  const found = extractDomainKeywordsFromJd('React, ReactJS, Golang, Go, PostgreSQL, Postgres, HTML5 and HTML');
  assert.equal(found.length, 4, found.join());
});

test('C# and .NET are keywords, and NET is not', () => {
  assert.deepEqual(extractDomainKeywordsFromJd('Looking for C#, .NET Core and ASP.NET developers').sort(), ['.net', 'asp.net', 'c#']);
});

test('trade words of a Vietnamese post are found, in either accent style', () => {
  const jd = 'Tuyển kế toán: kê khai thuế, lập báo cáo tài chính, thiết kế đồ họa là lợi thế.';
  assert.deepEqual(extractDomainKeywordsFromJd(jd).sort(), ['báo cáo tài chính', 'kê khai thuế', 'kế toán', 'thiết kế đồ họa'].sort());
  assert.equal(containsTerm('Thiết kế đồ hoạ', 'thiết kế đồ họa'), true);
});

test('sentences and headings of a Chinese, Japanese or Korean post are not keywords', () => {
  assert.deepEqual(
    extractDomainKeywordsFromJd('岗位职责：我们正在招聘一名高级工程师。任职要求：熟悉数据分析、供应链。'),
    ['数据分析', '供应链'],
  );
  assert.deepEqual(
    extractDomainKeywordsFromJd('백엔드 개발자를 모집합니다. 자격 요건: 클라우드를 이용한 개발 경험이 있는 분'),
    ['클라우드', '백엔드', '개발자'],
  );
  assert.deepEqual(extractDomainKeywordsFromJd('応募資格：クラウドの経験、歓迎条件：データ分析'), ['クラウド', 'データ分析']);
});

test('the CV text leaves out what is not printed', () => {
  const text = cvText({
    ...BLANK_CV.content,
    skills: [{ ...skills(['Kafka']), category: 'Zcategory', proficiency: 'expert' }],
    languages: [{ id: 'l', language: 'English', fluency: 'professional', hidden: false }],
  });
  assert.match(text, /Tools\nKafka/);
  assert.doesNotMatch(text, /Zcategory|expert|professional/);
  assert.match(text, /English/);
});
