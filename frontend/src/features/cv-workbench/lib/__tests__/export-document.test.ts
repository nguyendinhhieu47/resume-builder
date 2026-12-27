import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import type { CvDetail } from '@/contracts/cv.contract';
import { parseResumeText } from '../../../../lib/cv-import/parse-text.ts';
import { SUPPORTED_LOCALES as LOCALES } from '../../../../i18n/locales.ts';
import { cvPdfLabels } from '../../../../lib/cv-pdf-labels.ts';
import { INDUSTRY_PRESET_IDS } from '../../../../lib/resume-presets.ts';
import { exportSections } from '../export-document.ts';
import { cvMarkdown } from '../export-markdown.ts';
import { cvWordHtml } from '../export-word.ts';

const MOCK: CvDetail = JSON.parse(readFileSync(new URL('../../../../mocks/cv.mock.json', import.meta.url), 'utf8'));
const entry = { id: '00000000-0000-4000-8000-000000000001', hidden: false };
const hidden = { id: '00000000-0000-4000-8000-000000000002', hidden: true };

const CV: CvDetail = {
  ...MOCK,
  title: 'SECRET title',
  designConfig: {
    paperSize: 'a4',
    fontSize: 10,
    lineHeight: 0.62,
    marginMm: 15,
    documentLanguage: 'vi',
    sectionTitles: { experience: 'Chặng đường' },
    sectionOrder: ['skills', 'experience'],
  },
  content: {
    personalInfo: { fullName: 'Lê <Hà>', title: 'Kế toán', email: 'ha@example.com', gender: 'female', dateOfBirth: '18/12/1997', summary: 'Dòng một\nDòng hai', objective: 'Mục tiêu của tôi' },
    profiles: [],
    experience: [
      { ...entry, position: 'Kế toán trưởng', company: 'Hoa Sen', location: 'Hà Nội', startDate: '01/2020', endDate: '01/2021', isCurrentRole: true, highlights: ['Giảm 30% công nợ', ' '] },
      { ...hidden, position: 'SECRET', company: 'SECRET', startDate: '', endDate: null, isCurrentRole: false, highlights: ['SECRET'] },
    ],
    education: [{ ...entry, institution: 'Đại học Kinh tế', degree: 'Cử nhân', field: 'Kế toán', startDate: '2015', endDate: '2019', gpa: '3.6', highlights: ['Học bổng'] }],
    skills: [{ ...entry, name: 'Phần mềm', category: 'x', keywords: ['MISA', 'Excel'] }, { ...hidden, name: 'SECRET', category: '', keywords: [] }],
    projects: [{ ...entry, name: 'Số hóa', description: 'Lưu chứng từ', url: 'sohoa.vn', sourceUrl: 'https://github.com/ha/sohoa', technologies: ['OCR'], highlights: ['Xong sớm'] }],
    languages: [{ ...entry, language: 'Tiếng Anh', fluency: 'fluent', certification: 'IELTS 7.0' }],
    certifications: [{ ...entry, title: 'CPA', issuer: 'Bộ Tài chính', date: '2021', url: 'https://chungchi.example.com/7', description: 'Loại giỏi' }],
    awards: [{ ...entry, title: 'Nhân viên của năm', awarder: 'Hoa Sen', date: '2022', url: 'giai.vn', description: 'Toàn quốc' }],
    volunteer: [{ ...entry, organization: 'Áo ấm', position: 'Thủ quỹ', startDate: '2018', endDate: '2019', isCurrentRole: false, highlights: ['Quyên góp'] }],
    interests: [{ ...entry, name: 'Thể thao', keywords: ['Bơi'] }],
    references: [{ ...entry, name: 'Trần An', position: 'Giám đốc', company: 'Hoa Sen', email: 'an@example.com', phone: '0900000002', description: 'Quản lý cũ' }],
  },
};

const labels = cvPdfLabels(CV, 'en');
const markdown = cvMarkdown(CV, labels);
const word = cvWordHtml(CV, labels);

/** What the pages of the CV have on them. */
const SHOWN = [
  'Kế toán trưởng', 'Hoa Sen', 'Hà Nội', '01/2020 – Hiện tại', 'Giảm 30% công nợ', 'Cử nhân, Kế toán', 'Đại học Kinh tế', '2015 – 2019',
  '3.6', 'Học bổng', 'Phần mềm', 'MISA, Excel', 'Số hóa', 'Lưu chứng từ', 'sohoa.vn', 'OCR', 'Xong sớm', 'Tiếng Anh', 'Thành thạo (IELTS 7.0)',
  'CPA', 'Bộ Tài chính', '2021', 'Loại giỏi', 'Nhân viên của năm', 'giai.vn', 'Toàn quốc', 'Thủ quỹ', 'Áo ấm', 'Quyên góp', 'Thể thao', 'Bơi',
  'Trần An', 'Giám đốc, Hoa Sen', 'an@example.com', '0900000002', 'Quản lý cũ', 'ha@example.com', '18/12/1997', 'Mục tiêu của tôi',
];

for (const [name, text] of [['Markdown', markdown], ['Word', word]] as const) {
  describe(`${name} export`, () => {
    it('has everything the pages show, and nothing that is hidden', () => {
      assert.deepEqual(SHOWN.filter((words) => !text.includes(words)), []);
      assert.doesNotMatch(text, /SECRET/);
    });

    it('has the headings, the order and the language of the CV', () => {
      const headings = text.match(name === 'Word' ? /<h2>.*?<\/h2>/g : /^## .*/gm)?.map((line) => line.replace(/<\/?h2>|^## /g, ''));
      const { summary, objective, skills, projects, education, languages, certifications, awards, volunteer, interests, references } = labels;
      assert.equal(headings?.length, 12);
      assert.deepEqual(headings?.slice(0, 2), [skills, 'Chặng đường']);
      const all = [summary, objective, skills, 'Chặng đường', projects, education, languages, certifications, awards, volunteer, interests, references];
      assert.deepEqual([...(headings ?? [])].sort(), all.sort());
      assert.doesNotMatch(text, /Present|Experience|Skills|fluent/);
    });
  });
}

it('the Word document escapes what the person wrote, and keeps lines apart', () => {
  assert.match(word, /<h1>Lê &lt;Hà&gt;<\/h1>/);
  assert.match(word, /Dòng một<br>Dòng hai/);
  assert.match(word, /<html lang="vi">/);
});

it('what can be pressed in the PDF can be pressed in the Word document', () => {
  const links = [...word.matchAll(/<a href="([^"]*)">(.*?)<\/a>/g)].map(([, href, text]) => `${text} > ${href}`);
  assert.deepEqual(links, [
    'ha@example.com > mailto:ha@example.com',
    'sohoa.vn > https://sohoa.vn/',
    'github.com/ha/sohoa > https://github.com/ha/sohoa',
    'CPA > https://chungchi.example.com/7',
    'giai.vn > https://giai.vn/',
    '0900000002 > tel:0900000002',
    'an@example.com > mailto:an@example.com',
  ]);
  const odd = { ...CV, content: { ...CV.content, projects: [{ ...CV.content.projects[0], url: 'javascript:alert(1)' }, { ...CV.content.projects[0], url: 'https://a.vn/?x="><b>' }] } };
  const html = cvWordHtml(odd, labels);
  assert.doesNotMatch(html, /href="javascript|"><b>/);
});

it('the same address in both links of a project is there once', () => {
  const projects = [{ ...CV.content.projects[0], url: 'https://github.com/an/p', sourceUrl: 'github.com/an/p/' }];
  const html = cvWordHtml({ ...CV, content: { ...CV.content, projects } }, labels);
  assert.equal(html.split('github.com/an/p</a>').length - 1, 1);
});

it('a CV with nothing in it has no headings', () => {
  const empty = { ...CV, content: { personalInfo: { fullName: '', title: '', email: '' }, experience: [], education: [], skills: [], projects: [] } } as unknown as CvDetail;
  assert.deepEqual(exportSections(empty, labels), []);
  assert.equal(cvMarkdown(empty, labels).trim(), '');
});

for (const locale of LOCALES) {
  it(`${locale}: EzCV reads its own Markdown back`, () => {
    const projects = [{ ...CV.content.projects[0], name: 'Harbour', url: 'https://harbour.example.com', sourceUrl: 'https://github.com/an/harbour' }];
    const awards = [{ ...CV.content.awards![0], awarder: 'City', url: 'https://awards.example.com/7', description: '' }];
    const designConfig = { ...CV.designConfig!, documentLanguage: locale, sectionTitles: {} };
    const cv: CvDetail = { ...MOCK, designConfig, content: { ...MOCK.content, projects, awards } };
    const { content } = parseResumeText(cvMarkdown(cv, cvPdfLabels(cv, 'en')), { sourceFormat: 'markdown' });
    const shown = <T extends { hidden?: boolean }>(entries: T[] | undefined) => (entries ?? []).filter((item) => !item.hidden);
    // The import has no place of its own for the town: it stays next to the company.
    assert.deepEqual(
      content.experience.map(({ position, company }) => [position, company]),
      shown(MOCK.content.experience).map(({ position, company, location }) => [position, `${company} | ${location}`]),
    );
    assert.deepEqual(content.experience.map(({ highlights }) => highlights.length), shown(MOCK.content.experience).map(({ highlights }) => highlights.length));
    assert.deepEqual(content.education.map(({ institution }) => institution), shown(MOCK.content.education).map(({ institution }) => institution));
    assert.deepEqual(content.projects.map(({ name, url, sourceUrl }) => [name, url, sourceUrl]), [['Harbour', 'https://harbour.example.com', 'https://github.com/an/harbour']]);
    assert.deepEqual(content.awards?.map(({ awarder, url }) => [awarder, url]), [['City', 'https://awards.example.com/7']]);
    assert.equal(content.skills.length, shown(MOCK.content.skills).length);
    assert.deepEqual(content.certifications?.map(({ title, date }) => [title, date]), shown(MOCK.content.certifications).map(({ title, date }) => [title, date]));
    assert.deepEqual(content.references?.map(({ name, email }) => [name, email]), shown(MOCK.content.references).map(({ name, email }) => [name, email]));
  });
}

/** Every section has an entry, whatever the language and the trade its headings are written for. */
const COUNTED = ['experience', 'education', 'skills', 'projects', 'languages', 'certifications', 'awards', 'volunteer', 'interests', 'references'] as const;
for (const locale of LOCALES) {
  for (const industry of [undefined, ...INDUSTRY_PRESET_IDS]) {
    it(`${locale}, ${industry ?? 'no trade'}: no section is lost between export and import`, () => {
      const cv: CvDetail = { ...CV, designConfig: { ...CV.designConfig!, documentLanguage: locale, industry, sectionTitles: {}, sectionOrder: undefined } };
      const { content } = parseResumeText(cvMarkdown(cv, cvPdfLabels(cv, 'en')), { sourceFormat: 'markdown' });
      assert.deepEqual(COUNTED.map((key) => [key, content[key]?.length ?? 0]), COUNTED.map((key) => [key, 1]));
      assert.equal(content.personalInfo.summary, 'Dòng một\nDòng hai');
      assert.equal(content.personalInfo.objective, 'Mục tiêu của tôi');
      assert.deepEqual(content.projects[0].technologies, ['OCR']);
    });
  }
}
