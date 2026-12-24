import './load-tsx.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';

import type { CvDetail } from '@/contracts/cv.contract';
import { splitLongWords } from '../contact-items.ts';
import { visiblePillBg } from '../pdf-theme.ts';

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

const MARGIN_MM = 15;
const CERT = '00000000-0000-4000-8000-000000000001';
const AWARD = '00000000-0000-4000-8000-000000000002';

const cvOn = (templateId: string): CvDetail => ({
  ...MOCK_CV,
  templateId,
  designConfig: { paperSize: 'a4', fontSize: 10, lineHeight: 0.62, marginMm: MARGIN_MM },
  content: {
    ...MOCK_CV.content,
    certifications: [{ id: CERT, title: 'Data Analytics', issuer: 'Google', date: '2023', description: 'Online course at https://www.coursera.example.org/verify/professional/8841203', hidden: false }],
    awards: [{ id: AWARD, title: 'Best paper', awarder: 'Association for Computing Machinery', date: '2016', url: 'https://hyperscale.example.com/awards/engineering/2023', hidden: false }],
  },
});

for (const templateId of ['azurill', 'corporate-clean', 'ditto', 'chikorita', 'monolith-dark', 'glalie']) {
  test(`${templateId}: details in the side column stay apart, and nothing leaves the paper`, async () => {
    const { pageMap } = await generateResumePdfWithPageMap(cvOn(templateId));
    const field = (key: string) => {
      const found = pageMap.fields.find((candidate) => candidate.key === `field/item/${key}`);
      assert.ok(found, `${key} is no longer tagged`);
      return found;
    };
    const issuer = field(`certifications/${CERT}/issuer`);
    const description = field(`certifications/${CERT}/description`);
    assert.ok(issuer.y + issuer.height <= description.y + 0.1, 'the description is below the issuer');
    const awarder = field(`awards/${AWARD}/awarder`);
    const url = field(`awards/${AWARD}/url`);
    assert.ok(awarder.page !== url.page || awarder.y + awarder.height <= url.y + 0.1, 'the link is below the awarder');

    const rightEdge = pageMap.pages[0].width - MARGIN_MM * 2.83465;
    const past = pageMap.fields.filter(({ x, width }) => x + width > rightEdge + 1);
    assert.deepEqual(past.map(({ key }) => key), []);
  });
}

test('swiss-grid: the contacts keep the lines they were packed into', async () => {
  const { pageMap } = await generateResumePdfWithPageMap(cvOn('swiss-grid'));
  const contacts = pageMap.fields.find(({ key }) => key === 'field/header/contacts');
  assert.ok(contacts);
  assert.ok(contacts.height < 4.5 * 8.5 * 1.35, `${contacts.height}pt is more than four lines`);
});

test('only a very long word gets a line of its own', () => {
  assert.deepEqual(splitLongWords('Score 96 of 100'), [{ text: 'Score 96 of 100', isLongWord: false }]);
  assert.deepEqual(splitLongWords('See https://credentials.example.com/8841203 for proof'), [
    { text: 'See', isLongWord: false },
    { text: 'https://credentials.example.com/8841203', isLongWord: true },
    { text: 'for proof', isLongWord: false },
  ]);
});

test('a pill in the colour of its column turns white, any other keeps its colour', () => {
  assert.equal(visiblePillBg('#e8e7f9', '#e0e7ff'), '#ffffff');
  assert.equal(visiblePillBg('#ffedd5', '#f3efe9'), '#ffedd5');
});
