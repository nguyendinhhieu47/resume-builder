/** An entry that was just added is empty, and shows nowhere until something is typed in it. */
import '../../../../lib/pdf-engine/__tests__/load-tsx.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import { CvContentSchema, type CvContent, type CvDetail } from '../../../../contracts/cv.contract.ts';
import { hasContent } from '../../../../lib/cv-entries.ts';
import { ALL_TEMPLATE_SPEC_IDS } from '../../../../lib/pdf-engine/template-specs.ts';
import { cvPdfLabels } from '../../../../lib/cv-pdf-labels.ts';
import { extractEmbeddedEzcvData } from '../../../../lib/cv-import/extract-embedded.ts';
import { readPdf, squash } from '../../../../lib/pdf-engine/__tests__/pdf-contents.ts';
import { contentForAi } from '../ai-content.ts';
import type { ChatProposal } from '../ai-proposal.ts';
import { evaluateAtsCompliance } from '../ats-evaluator.ts';
import { checkIssues } from '../check-issues.ts';
import { BLANK_CV } from '../cv-history-reducer.ts';
import { getEntryRows } from '../entry-rows.ts';
import { cvMarkdown } from '../export-markdown.ts';
import { cvWordHtml } from '../export-word.ts';
import { newEntry } from '../new-entry.ts';
import { addKeyword } from '../skill-keyword.ts';

const { cvAfterProposal, proposalView } = await import('../ai-proposal.ts');
const { generateResumePdfWithPageMap } = await import('../../../../lib/pdf-engine/resume-pdf-document.tsx');

const realFetch = globalThis.fetch;
before(() => {
  globalThis.fetch = async (url) =>
    new Response(readFileSync(new URL(`../../../../../public${url}`, import.meta.url)), {
      headers: { 'Content-Type': String(url).endsWith('.wasm') ? 'application/wasm' : 'font/ttf' },
    });
});
after(() => {
  globalThis.fetch = realFetch;
});

type Section = keyof typeof newEntry;
const SECTIONS = Object.keys(newEntry) as Section[];

const cvWith = (content: Partial<CvContent>, templateId = 'harvard-ats-clean'): CvDetail => ({
  ...BLANK_CV,
  templateId,
  content: { ...BLANK_CV.content, personalInfo: { ...BLANK_CV.content.personalInfo, fullName: 'Lê Hà' }, ...content },
});
const added = (section: Section, over: object = {}) => ({ [section]: [{ ...newEntry[section](), ...over }] }) as Partial<CvContent>;
const allEmpty = () => Object.assign({}, ...SECTIONS.map((section) => added(section))) as Partial<CvContent>;

const pdfOf = async (cv: CvDetail) => {
  const { blob, pageMap } = await generateResumePdfWithPageMap(cv, cvPdfLabels(cv, 'en'));
  const file = new Uint8Array(await blob.arrayBuffer());
  const { text } = await readPdf(file);
  return { text: text.replace(/\s+/g, ' ').trim(), attached: await extractEmbeddedEzcvData(file), pageMap };
};

describe('an added entry', () => {
  for (const section of SECTIONS) {
    it(`${section}: is empty, valid, and new each time`, () => {
      const entry = newEntry[section]();
      assert.equal(hasContent(entry), false);
      assert.notEqual(entry.id, newEntry[section]().id);
      const { success } = CvContentSchema.shape[section].safeParse([entry]);
      assert.ok(success);
      const [row] = getEntryRows(cvWith(added(section)).content, section, { locale: 'vi', present: 'nay', levelOf: () => '' });
      assert.deepEqual([row.title, row.detail], ['', '']);
    });
  }

  it('has one empty bullet point where there are bullet points', () => {
    assert.deepEqual(newEntry.experience().highlights, ['']);
    assert.deepEqual(newEntry.projects().highlights, ['']);
  });
});

describe('an entry that is still empty', () => {
  const none = cvWith({});
  const some = cvWith(allEmpty());

  for (const templateId of ['harvard-ats-clean', 'modern-split', 'photo-burgundy', 'nordic-pastel']) {
    it(`${templateId}: is not on the page, nor its heading, nor in the attached data`, async () => {
      const [before, after] = [await pdfOf({ ...none, templateId }), await pdfOf({ ...some, templateId })];
      assert.equal(after.text, before.text);
      assert.deepEqual(after.attached, before.attached);
    });
  }

  it('is not in the exports', () => {
    const labels = cvPdfLabels(none, 'en');
    assert.equal(cvMarkdown(some, labels), cvMarkdown(none, labels));
    assert.equal(cvWordHtml(some, labels), cvWordHtml(none, labels));
  });

  it('changes neither the score nor what is worth fixing', () => {
    const [before, after] = [evaluateAtsCompliance(none), evaluateAtsCompliance(some)];
    assert.deepEqual(after, before);
    assert.deepEqual(checkIssues(after), checkIssues(before));
  });

  it('is not sent to the AI, nor an empty bullet point', () => {
    const job = { ...newEntry.experience(), position: 'Kế toán', highlights: ['Lập báo cáo', ' ', ''] };
    const sent = contentForAi(cvWith({ ...allEmpty(), experience: [newEntry.experience(), job] }).content);
    assert.deepEqual(sent.experience, [{ ...job, highlights: ['Lập báo cáo'] }]);
    for (const section of SECTIONS.filter((name) => name !== 'experience')) assert.deepEqual(sent[section], [], section);
  });

  it('stays in the CV when a proposal of the AI, which has not seen it, is applied', () => {
    const empty = newEntry.experience();
    const job = { ...newEntry.experience(), position: 'Kế toán', highlights: ['Lập báo cáo', ''] };
    const cv = cvWith({ experience: [empty, job] });
    const before = { experience: contentForAi(cv.content).experience };
    const proposal = {
      id: 'p', kind: 'patch_content', before, status: 'pending',
      payload: { experience: [{ ...before.experience[0], highlights: ['Lập 12 báo cáo'] }] },
    } as unknown as ChatProposal;
    const { changes } = proposalView(proposal, cv);
    assert.deepEqual(changes.flatMap(({ kind, rows }) => rows.map((row) => [kind, row.field])), [['changed', 'highlights']]);
    const { experience } = cvAfterProposal(cv, proposal)!.content;
    assert.deepEqual(experience.map(({ id }) => id), [empty.id, job.id]);
    assert.deepEqual(experience[1].highlights.filter(Boolean), ['Lập 12 báo cáo']);
  });

  it('is not a link in the header either, until it has a name or an address', async () => {
    const link = { id: crypto.randomUUID(), network: 'LinkedIn', username: '', url: '', hidden: false };
    const cv = cvWith({ profiles: [link, { ...link, username: ' ', url: ' ' }] });
    for (const templateId of ['harvard-ats-clean', 'photo-burgundy']) {
      const [before, after] = [await pdfOf({ ...none, templateId }), await pdfOf({ ...cv, templateId })];
      assert.equal(after.text, before.text);
      assert.deepEqual(after.attached, before.attached);
    }
    assert.equal(cvMarkdown(cv, cvPdfLabels(cv, 'en')), cvMarkdown(none, cvPdfLabels(none, 'en')));
    assert.deepEqual(contentForAi(cv.content).profiles, []);

    const named = [{ ...link, username: 'leha' }, { ...link, network: 'GitHub', url: 'https://github.com/leha' }];
    const { text } = await pdfOf(cvWith({ profiles: named }));
    assert.ok(text.includes('LinkedIn: @leha') && text.includes('github.com/leha'), text);
    assert.deepEqual(contentForAi(cvWith({ profiles: named }).content).profiles, named);
  });

  it('does not take the keyword of a job post, which would be shown without a name', () => {
    const cv = cvWith({ skills: [newEntry.skills()] });
    const result = addKeyword(cv, 'Excel', { id: 'n', name: 'Kỹ năng' });
    assert.equal(result?.added.isNewGroup, true);
    assert.deepEqual(result?.cv.content.skills.map(({ name, keywords }) => [name, keywords]), [['', []], ['Kỹ năng', ['Excel']]]);
  });
});

describe('an entry with one thing in it has nothing around it', () => {
  const HALF: [Section | 'interests' | 'volunteer' | 'references', object, string][] = [
    ['experience', { position: 'Kế toán' }, 'Kế toán'],
    ['experience', { company: 'Hoa Sen' }, 'Hoa Sen'],
    ['experience', { position: 'Kế toán', endDate: '2022' }, 'Kế toán 2022'],
    ['experience', { position: 'Kế toán', startDate: '2020' }, 'Kế toán 2020 – Present'],
    ['experience', { position: 'Kế toán', isCurrentRole: true }, 'Kế toán'],
    ['experience', { position: 'Kế toán', startDate: '2020', isCurrentRole: true }, 'Kế toán 2020 – Present'],
    ['education', { field: 'Kế toán' }, 'Kế toán'],
    ['education', { institution: 'Đại học' }, 'Đại học'],
    ['projects', { name: 'Số hóa' }, 'Số hóa'],
    ['skills', { name: 'Phần mềm' }, 'Phần mềm'],
    ['skills', { keywords: ['Excel', ' '] }, 'Excel'],
    ['certifications', { issuer: 'Bộ Tài chính' }, 'Bộ Tài chính'],
    ['awards', { title: 'Giải nhất' }, 'Giải nhất'],
    ['volunteer', { position: 'Thủ quỹ', organization: '', startDate: '', endDate: null, isCurrentRole: false, highlights: [''] }, 'Thủ quỹ'],
    ['volunteer', { position: 'Thủ quỹ', organization: '', startDate: '', endDate: null, isCurrentRole: true, highlights: [''] }, 'Thủ quỹ'],
    ['interests', { name: '', keywords: ['Bơi'] }, 'Bơi'],
    ['interests', { name: 'Thể thao', keywords: [''] }, 'Thể thao'],
    ['references', { name: 'Trần An', position: '', company: '' }, 'Trần An'],
  ];

  for (const [section, over, expected] of HALF) {
    it(`${section}: ${expected}`, async () => {
      const base = section in newEntry ? newEntry[section as Section]() : { id: crypto.randomUUID(), hidden: false };
      const cv = cvWith({ [section]: [{ ...base, ...over }] } as Partial<CvContent>);
      const design = { ...cv.designConfig!, documentLanguage: 'en' as const };
      const { text } = await pdfOf({ ...cv, designConfig: design });
      const heading = cvPdfLabels({ designConfig: design }, 'en')[section]!;
      const at = text.toLowerCase().indexOf(heading.toLowerCase());
      assert.ok(at >= 0, `${heading} in ${text}`);
      assert.equal(text.slice(at + heading.length).replace('Page 1 of 1', '').trim(), expected);

      const lines = cvMarkdown({ ...cv, designConfig: design }, cvPdfLabels({ designConfig: design }, 'en')).trim().split('\n');
      const body = lines.slice(lines.findIndex((line) => line.startsWith('## ')) + 1).join(' ');
      assert.doesNotMatch(body.replace(/^\s*(- |### )/, ''), /(^|\s)[-–|:,·]\s*$|^\s*[-–|:,·]|\*\*\*\*/, body);
    });
  }
});

describe('a CV without a name', () => {
  // The fonts of the other languages come from the server.
  const NAMES = { vi: 'Họ và tên của bạn', en: 'Your full name' } as const;

  for (const templateId of ALL_TEMPLATE_SPEC_IDS) {
    it(`${templateId}: says in its language where the name goes, but only in the builder`, async () => {
      for (const [documentLanguage, name] of Object.entries(NAMES)) {
        const cv = { ...BLANK_CV, templateId, designConfig: { ...BLANK_CV.designConfig!, documentLanguage } } as CvDetail;
        const labels = cvPdfLabels(cv, 'en');
        const textOf = async (showsPlaceholders: boolean) => {
          const { blob } = await generateResumePdfWithPageMap(cv, labels, { showsPlaceholders });
          return squash((await readPdf(new Uint8Array(await blob.arrayBuffer()))).text);
        };
        assert.ok((await textOf(true)).includes(squash(name)), documentLanguage);
        const sent = await textOf(false);
        assert.equal(sent.includes(squash(name)) || sent.includes('yourfullname'), false, documentLanguage);
      }
    });
  }
});
