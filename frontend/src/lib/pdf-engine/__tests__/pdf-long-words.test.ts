/** A name written without spaces, as in a pasted address, stays on the paper and off the text beside it. */
import './load-tsx.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import type { CvContent, CvDetail } from '@/contracts/cv.contract';
import { ALL_TEMPLATE_SPEC_IDS } from '../template-specs.ts';

const { generateResumePdfWithPageMap } = await import('../resume-pdf-document.tsx');
const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');

const realFetch = globalThis.fetch;
before(() => {
  globalThis.fetch = async (url) =>
    new Response(readFileSync(new URL(`../../../../public${url}`, import.meta.url)), {
      headers: { 'Content-Type': String(url).endsWith('.wasm') ? 'application/wasm' : 'font/ttf' },
    });
});
after(() => {
  globalThis.fetch = realFetch;
});

const LONG = 'CôngtyTráchnhiệmHữuhạn'.repeat(6);
const MARGIN_MM = 15;
const entry = { id: '00000000-0000-4000-8000-000000000001', hidden: false };
const CONTENT = {
  personalInfo: { fullName: 'Lê Hà', title: 'Kế toán', email: 'ha@example.com' },
  profiles: [],
  experience: [{ ...entry, position: 'Kế toán', company: LONG, location: 'Hà Nội', startDate: '2020', endDate: '2022', isCurrentRole: false, highlights: ['Lập báo cáo'] }],
  education: [{ ...entry, institution: LONG, degree: 'Cử nhân', field: 'Kế toán', startDate: '2015', endDate: '2019', gpa: '3.6', highlights: [] }],
  volunteer: [{ ...entry, position: 'Thủ quỹ', organization: LONG, location: 'Huế', startDate: '2018', endDate: '2019', isCurrentRole: false, highlights: [] }],
  skills: [], projects: [], certifications: [], awards: [], interests: [], references: [],
} as unknown as CvContent;

/** The texts on the first page, each with where it starts and ends across the page. */
async function textsOf(blob: Blob) {
  const pdf = await getDocument({ data: new Uint8Array(await blob.arrayBuffer()), verbosity: 0 }).promise;
  const { items } = await (await pdf.getPage(1)).getTextContent();
  const texts = items.flatMap((item) =>
    'str' in item && item.str.trim() ? [{ text: item.str, from: item.transform[4], to: item.transform[4] + item.width, y: item.transform[5] }] : []
  );
  await pdf.destroy();
  return texts;
}

describe('a long name without spaces', () => {
  for (const templateId of ALL_TEMPLATE_SPEC_IDS) {
    it(templateId, async () => {
      const cv = { id: 'x', title: '', templateId, designConfig: { paperSize: 'a4', fontSize: 10, lineHeight: 0.62, marginMm: MARGIN_MM, documentLanguage: 'vi' }, content: CONTENT } as unknown as CvDetail;
      const { blob, pageMap } = await generateResumePdfWithPageMap(cv);
      const texts = await textsOf(blob);
      const rightEdge = pageMap.pages[0].width - MARGIN_MM * 2.83465;
      assert.deepEqual(texts.filter(({ to }) => to > rightEdge + 1).map(({ text, to }) => `${text} ${Math.round(to)}`), []);
      for (const name of ['Hà Nội', 'Huế', '3.6']) {
        const beside = texts.find(({ text }) => text.includes(name));
        assert.ok(beside, name);
        const under = texts.filter((other) => other.text.includes('ngty') && Math.abs(other.y - beside.y) < 3 && other.from < beside.to + 4 && other.to > beside.from - 4);
        assert.deepEqual(under.map(({ text }) => text), [], name);
      }
    });
  }
});
