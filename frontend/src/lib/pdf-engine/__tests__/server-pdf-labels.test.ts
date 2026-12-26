import './load-tsx.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';

import type { CvDetail } from '@/contracts/cv.contract';
import { cvPdfLabels } from '../../cv-pdf-labels.ts';
import { normalizeLegacyPersonalLinks } from '../../resume-presets.ts';
import { readPdf } from './pdf-contents.ts';

const { generateResumePdfBlob } = await import('../resume-pdf-document.tsx');
const { renderDocumentPdfOnServer } = await import('../server-pdf-renderer.server.ts');
const MOCK_CV: CvDetail = JSON.parse(readFileSync(new URL('../../../mocks/cv.mock.json', import.meta.url), 'utf8'));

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

test('the PDF of the server has the headings of the CV, as the one of the browser', async () => {
  const cv = normalizeLegacyPersonalLinks({
    ...MOCK_CV,
    designConfig: {
      paperSize: 'a4',
      fontSize: 10,
      lineHeight: 0.62,
      marginMm: 15,
      documentLanguage: 'vi',
      industry: 'business',
      sectionTitles: { experience: 'Chặng đường của tôi' },
    },
  });
  const { pdf } = await renderDocumentPdfOnServer({ ...cv, locale: 'en' });
  const blob = await generateResumePdfBlob(cv, cvPdfLabels(cv, 'en'));
  const [server, browser] = [await readPdf(pdf), await readPdf(new Uint8Array(await blob.arrayBuffer()))];
  assert.match(server.text, /chặng đường của tôi/i);
  assert.equal(server.text, browser.text);
});

test('a CV or letter that stores no design has the size and margins of the editor', async () => {
  const { generateCoverLetterPdfBlob } = await import('../cover-letter-pdf-document.tsx');
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  /** Every piece of text with its size and place. */
  const pageOf = async (data: Uint8Array) => {
    const page = await (await getDocument({ data: new Uint8Array(data), verbosity: 0 }).promise).getPage(1);
    return (await page.getTextContent()).items.map((item) => ('str' in item ? [item.str, item.transform] : []));
  };
  const cv = normalizeLegacyPersonalLinks({ ...MOCK_CV, templateId: 'compact-dense', designConfig: {} as never });
  const blob = await generateResumePdfBlob(cv, cvPdfLabels(cv, 'en'));
  const { pdf } = await renderDocumentPdfOnServer({ ...cv, locale: 'en' });
  assert.deepEqual(await pageOf(pdf), await pageOf(new Uint8Array(await blob.arrayBuffer())));

  const content = { sender: { fullName: 'An', title: '', email: 'an@example.com' }, recipient: { name: 'HR' }, date: '', subject: '', greeting: 'Hi', paragraphs: ['Hello '.repeat(60)], signOff: 'Bye' };
  const letter = { id: 'l', docType: 'cover_letter', title: 'L', slug: 'l', templateId: 'harvard-ats-clean', designConfig: {}, content };
  const letterBlob = await generateCoverLetterPdfBlob(letter as never);
  const letterPdf = await renderDocumentPdfOnServer(letter as never);
  assert.deepEqual(await pageOf(letterPdf.pdf), await pageOf(new Uint8Array(await letterBlob.arrayBuffer())));
});
