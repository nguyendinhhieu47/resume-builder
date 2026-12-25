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
