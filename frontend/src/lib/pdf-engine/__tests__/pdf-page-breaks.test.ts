import './load-tsx.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';

import type { CvDetail } from '@/contracts/cv.contract';

const { generateResumePdfWithPageMap } = await import('../resume-pdf-document.tsx');
const MOCK_CV: CvDetail = JSON.parse(readFileSync(new URL('../../../mocks/cv.mock.json', import.meta.url), 'utf8'));

// The real engine and fonts, from the files the site serves.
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

const SENTENCE = 'Reduced cluster memory footprint by 62% across 140 nodes by migrating JVM microservices to zero-copy Go services. ';

/** Three jobs with `count` bullets of `length` characters each. */
function cvWithBullets(templateId: string, count: number, length: number): CvDetail {
  const highlights = Array.from({ length: count }, (_, index) => `${index + 1} ${SENTENCE.repeat(8)}`.slice(0, length));
  const [job] = MOCK_CV.content.experience;
  const ids = [1, 2, 3].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
  return {
    ...MOCK_CV,
    templateId,
    designConfig: { paperSize: 'a4', fontSize: 10, lineHeight: 0.62, marginMm: 15 },
    content: { ...MOCK_CV.content, experience: ids.map((id) => ({ ...job, id, highlights })) },
  };
}

// One column, rows with a label beside them, two timelines, and two columns.
for (const templateId of ['terminal-noir', 'bronzor', 'timeline-atlas', 'photo-timeline', 'modern-split']) {
  for (const [count, length] of [[6, 140], [6, 300], [20, 140]]) {
    test(`${templateId}: 3 x ${count} bullets of ${length} characters break over pages without overlap`, async () => {
      const cv = cvWithBullets(templateId, count, length);
      const { pageMap } = await generateResumePdfWithPageMap(cv);
      const bullets = pageMap.fields.filter(({ key }) => key.startsWith('field/highlight/experience/'));
      assert.equal(new Set(bullets.map(({ key }) => key)).size, count * 3, 'every bullet is on a page');

      const texts = pageMap.fields.filter(({ key }) => !key.startsWith('field/header/'));
      const clashes: string[] = [];
      texts.forEach((a, index) => {
        for (const b of texts.slice(index + 1)) {
          if (a.page !== b.page || a.key === b.key) continue;
          const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
          const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
          if (down > 2 && across > 2) clashes.push(`page ${a.page}: ${a.key} / ${b.key}`);
        }
      });
      assert.deepEqual(clashes, []);
    });
  }
}
