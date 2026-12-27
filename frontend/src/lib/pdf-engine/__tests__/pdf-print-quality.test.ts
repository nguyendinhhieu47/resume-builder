/**
 * What an employer sees and presses: rows on one line, columns that start level, nothing past the
 * margin, sections apart, links that go somewhere, and page numbers. Measured in every template.
 */
import './load-tsx.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import type { CvDetail } from '@/contracts/cv.contract';
import { createCoverCv } from '../../cover-samples/index.ts';
import { cvPdfLabels } from '../../cv-pdf-labels.ts';
import { ALL_TEMPLATE_SPEC_IDS, getTemplateSpec } from '../template-specs.ts';
import { printedPages, type PrintedPage } from './pdf-contents.ts';

const { generateResumePdfWithPageMap } = await import('../resume-pdf-document.tsx');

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

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const SENTENCE =
  'Collaborated on requirement analysis, database schema design, code reviews and bug fixing to improve the stability of the platform.';
const job = (n: number, position: string, last: string) => ({
  id: id(n), position, company: 'Northwind Logistics', location: 'Da Nang', startDate: '2021-07-01', endDate: '2023-01-15',
  isCurrentRole: false, highlights: [SENTENCE, last], hidden: false,
});

const CONTENT = {
  personalInfo: {
    fullName: 'Alex Rivermoor', title: 'Backend Engineer', email: 'alex@example.com', phone: '+84 900 000 000',
    location: 'Da Nang', website: 'https://alex.example.com', summary: `${SENTENCE} ${SENTENCE}`,
  },
  profiles: [
    { id: id(1), network: 'LinkedIn', username: 'alexr', url: 'https://www.linkedin.com/in/alexr', hidden: false },
    { id: id(2), network: 'GitHub', username: 'alexr', url: '', hidden: false },
  ],
  experience: [job(3, 'Firstjob', 'Firstend'), job(4, 'Secondjob', 'Secondend')],
  education: [{ id: id(5), institution: 'Seaside University', degree: 'Bachelor', field: 'IT', startDate: '2017-09-01', endDate: '2021-06-30', highlights: [], hidden: false }],
  skills: [{ id: id(6), name: 'Languages', category: 'General', keywords: ['Go', 'Java'], hidden: false }],
  projects: [{ id: id(7), name: 'Harbour', description: SENTENCE, url: 'https://github.com/alexr/harbour', technologies: ['Go'], highlights: [], hidden: false }],
  languages: [],
  certifications: [{ id: id(8), title: 'Cloudcert', issuer: 'Example Cloud', date: '2024-05-01', url: 'https://certs.example.com/123', hidden: false }],
  awards: [{ id: id(9), title: 'Topaward', awarder: 'City Tech Week', date: '2022', url: 'https://awards.example.com/7', hidden: false }],
  interests: [], volunteer: [],
  references: [{ id: id(10), name: 'Sam Birch', position: 'Manager', company: 'Northwind', email: 'sam@example.com', phone: '0900 000 001', hidden: false }],
} as unknown as CvDetail['content'];

const cvOn = (templateId: string, content = CONTENT): CvDetail => ({
  id: id(99), docType: 'resume', title: 'x', slug: 'x', templateId, status: 'draft', atsScore: null,
  content, createdAt: '2026-01-01', updatedAt: '2026-01-01',
}) as CvDetail;

async function print(cv: CvDetail) {
  const { blob, pageMap } = await generateResumePdfWithPageMap(cv, cvPdfLabels(cv, 'en'));
  return { pageMap, pages: await printedPages(new Uint8Array(await blob.arrayBuffer())) };
}

function find(pages: PrintedPage[], text: string) {
  for (const [page, { texts }] of pages.entries()) {
    const found = texts.find((item) => item.text.toLowerCase().includes(text.toLowerCase()));
    if (found) return { ...found, page };
  }
  throw new Error(`"${text}" is on no page`);
}

const LINKS = [
  'mailto:alex@example.com', 'tel:+84900000000', 'https://alex.example.com/', 'https://www.linkedin.com/in/alexr',
  'https://github.com/alexr', 'https://github.com/alexr/harbour', 'https://certs.example.com/123', 'https://awards.example.com/7',
  'mailto:sam@example.com', 'tel:0900000001',
];

const LONG = {
  ...CONTENT,
  experience: Array.from({ length: 9 }, (_, n) => ({ ...job(20 + n, `Job ${n}`, 'End'), highlights: Array(4).fill(SENTENCE) })),
} as CvDetail['content'];
const SHORT = {
  ...CONTENT, experience: [], references: [], awards: [], certifications: [],
} as CvDetail['content'];

for (const templateId of ALL_TEMPLATE_SPEC_IDS) {
  const spec = getTemplateSpec(templateId);

  describe(templateId, () => {
    it('is straight, inside its margins, and its links can be pressed', async () => {
      const { pages, pageMap } = await print(cvOn(templateId));

      for (const [title, beside] of [['Harbour', 'github.com/alexr/harbour'], ['Cloudcert', '05/2024'], ['Topaward', '2022'], ['Firstjob', '07/2021']]) {
        const [a, b] = [find(pages, title), find(pages, beside)];
        const apart = Math.abs(a.y - b.y);
        assert.ok(apart < 0.1 || (title === 'Harbour' && spec.columns === 2 && apart > 6), `${title} and ${beside} are ${apart.toFixed(2)}pt apart`);
      }

      const right = pages[0].width - Math.round(spec.defaultMarginMm * 2.83465);
      const past = pages.flatMap(({ texts }) => texts).filter(({ x, width }) => x + width > right + 0.6);
      assert.deepEqual(past.map(({ text, x, width }) => `${text} +${(x + width - right).toFixed(1)}`), []);

      const links = pages.flatMap((page) => page.links);
      assert.deepEqual(LINKS.filter((link) => !links.includes(link)), [], 'not a link');

      if (spec.columns === 2 && spec.headerPlacement === 'full-width' && !templateId.startsWith('photo-')) {
        const titles = pageMap.fields.filter(({ key, page }) => page === 0 && key.startsWith('field/sectionTitle/'));
        const left = Math.min(...titles.map(({ x }) => x));
        const tops = [titles.filter(({ x }) => x < left + 60), titles.filter(({ x }) => x >= left + 60)].map((column) => Math.min(...column.map(({ y }) => y)));
        assert.ok(Math.abs(tops[0] - tops[1]) < 0.6, `the columns start at ${tops}`);
      }
    });

    it('numbers its pages when there is more than one', async () => {
      const { pages, pageMap } = await print(cvOn(templateId, LONG));
      assert.ok(pages.length > 1);
      const numbers = pages.map(({ texts }) => texts.map(({ text }) => text).join(' ').match(/Page \d+ of \d+/)?.[0]);
      assert.deepEqual(numbers, pages.map((_, index) => `Page ${index + 1} of ${pages.length}`));

      // Nothing reaches down to the number, the frame of a card neither.
      for (const [index, { texts }] of pages.entries()) {
        const number = texts.find(({ text }) => text.startsWith('Page'))!;
        const bottom = Math.max(...pageMap.nodes.filter(({ page }) => page === index).map(({ y, height }) => y + height));
        assert.ok(bottom < number.y - 7, `page ${index + 1}: ${bottom.toFixed(1)} is down to the number at ${number.y.toFixed(1)}`);
      }

      const single = await print(cvOn(templateId, SHORT));
      assert.equal(single.pages.length, 1);
      assert.doesNotMatch(single.pages[0].texts.map(({ text }) => text).join(' '), /Page \d/);
    });
  });
}

const PLAIN = ALL_TEMPLATE_SPEC_IDS.filter((templateId) => {
  const { columns, layoutMode, sectionDecoration } = getTemplateSpec(templateId);
  return columns === 1 && layoutMode === 'single' && sectionDecoration !== 'card';
});

for (const templateId of PLAIN) {
  it(`${templateId}: sections are further apart than entries, and a heading is near its text`, async () => {
    const design = { sectionOrder: ['summary', 'experience', 'education', 'projects', 'skills'] };
    const { pages } = await print({ ...cvOn(templateId), designConfig: design as CvDetail['designConfig'] });
    const y = (text: string) => find(pages, text).y;
    const heading = y('Education');
    const between = y('Secondjob') - y('Firstend');
    const before = heading - y('Secondend');
    const after = y('Bachelor') - heading;
    assert.ok(before > between * 1.15, `section ${before.toFixed(1)}, entry ${between.toFixed(1)}`);
    assert.ok(before > after * 1.1, `before the heading ${before.toFixed(1)}, after it ${after.toFixed(1)}`);
  });
}

describe('the level of a skill', () => {
  for (const templateId of ['modern-split', 'chikorita', 'photo-navy']) {
    it(`${templateId}: is only there when it was chosen`, async () => {
      const text = async (level?: number) =>
        (await print(cvOn(templateId, { ...CONTENT, skills: [{ ...CONTENT.skills[0], level }] }))).pages.flatMap(({ texts }) => texts.map((item) => item.text)).join(' ');
      assert.match(await text(5), /Expert/);
      const without = await text();
      assert.doesNotMatch(without, /Advanced/);
      assert.match(without, /Go, Java/);
    });
  }
});

it('a long e-mail address in the side column leaves the other column where it is', async () => {
  const personalInfo = { ...CONTENT.personalInfo, email: 'alex.with.a.long.address@example.com' };
  for (const marginMm of [16, 30]) {
    const cv = { ...cvOn('glalie', { ...CONTENT, personalInfo }), designConfig: { marginMm } as CvDetail['designConfig'] };
    const { pages } = await print(cv);
    const right = pages[0].width - Math.round(marginMm * 2.83465);
    const past = pages.flatMap(({ texts }) => texts).filter(({ x, width }) => x + width > right + 0.6);
    assert.deepEqual(past.map(({ text }) => text), [], `${marginMm} mm`);
    assert.ok(pages[0].links.includes(`mailto:${personalInfo.email}`));
  }
});

it('the frame of a card stops above the page number', async () => {
  const cv = { ...createCoverCv('lapras'), id: id(99), docType: 'resume' } as unknown as CvDetail;
  const { pages, pageMap } = await print(cv);
  const { y } = find(pages, 'Page 1 of 2');
  const bottom = Math.max(...pageMap.nodes.filter(({ page }) => page === 0).map((node) => node.y + node.height));
  assert.ok(bottom < y - 7, `${bottom.toFixed(1)}, number at ${y.toFixed(1)}`);
});

it('the level of a skill is said in the language of the CV', async () => {
  const cv = cvOn('modern-split', { ...CONTENT, skills: [{ ...CONTENT.skills[0], level: 5 }] });
  const vietnamese = { ...cv, designConfig: { documentLanguage: 'vi' } as CvDetail['designConfig'] };
  const said = (await print(vietnamese)).pages.flatMap(({ texts }) => texts.map(({ text }) => text)).join(' ');
  assert.match(said, /Chuyên gia/);
  assert.doesNotMatch(said, /Expert/);
});

describe('a project with two links', () => {
  const app = 'https://harbour.example.com/';
  const code = 'https://github.com/alexr/harbour';
  const printed = async (templateId: string, links: { url?: string; sourceUrl?: string }) => {
    const content = { ...CONTENT, projects: [{ ...CONTENT.projects[0], url: undefined, ...links }] };
    const { pages, pageMap } = await print(cvOn(templateId, content));
    const field = (key: string) => pageMap.fields.find((found) => found.key === `field/item/projects/${id(7)}/${key}`);
    return { pages, field, links: pages.flatMap((page) => page.links) };
  };

  for (const templateId of ALL_TEMPLATE_SPEC_IDS) {
    it(`${templateId}: both can be pressed, under the name and inside the margin`, async () => {
      const { pages, field, links } = await printed(templateId, { url: app, sourceUrl: code });
      assert.deepEqual([app, code].filter((link) => !links.includes(link)), []);
      const [name, first, second] = ['name', 'url', 'sourceUrl'].map((key) => field(key)!);
      assert.ok(name.y + name.height <= first.y + 0.5, 'under the name');
      const [a, b] = [find(pages, 'harbour.example.com'), find(pages, 'github.com/alexr/harbour')];
      const isOneLine = Math.abs(a.y - b.y) < 0.1;
      assert.ok(isOneLine ? a.x + a.width < b.x : first.y + first.height <= second.y + 0.5, 'beside or below, not over it');
      if (getTemplateSpec(templateId).columns === 1) assert.ok(isOneLine, 'one line where there is room');
      const right = pages[0].width - Math.round(getTemplateSpec(templateId).defaultMarginMm * 2.83465);
      assert.deepEqual(pages.flatMap(({ texts }) => texts).filter(({ x, width }) => x + width > right + 0.6).map(({ text }) => text), []);
    });
  }

  it('two that are too long for one line stand below each other', async () => {
    const long = `https://github.com/alexr/${'a-long-name-'.repeat(7)}end`;
    const { field, links } = await printed('harvard-ats-clean', { url: app, sourceUrl: long });
    assert.ok(field('url')!.y + field('url')!.height <= field('sourceUrl')!.y + 0.5);
    assert.ok(links.includes(app) && links.includes(long));
  });

  it('only the second one stands where a single link stands', async () => {
    const only = await printed('harvard-ats-clean', { url: ' ', sourceUrl: code });
    const usual = await printed('harvard-ats-clean', { url: code });
    const place = ({ x, y }: { x: number; y: number }) => [x.toFixed(1), y.toFixed(1)];
    assert.deepEqual(place(only.field('sourceUrl')!), place(usual.field('url')!));
    assert.equal(only.field('url'), undefined);
    assert.ok(only.links.includes(code));
  });

  it('the same address twice is printed once, and a text that is no address is no link', async () => {
    const twice = await printed('harvard-ats-clean', { url: code, sourceUrl: 'github.com/alexr/harbour/' });
    assert.equal(twice.field('sourceUrl'), undefined);
    const text = await printed('harvard-ats-clean', { url: app, sourceUrl: 'on request' });
    assert.ok(find(text.pages, 'on request'));
    assert.equal(text.links.filter((link) => /request/.test(link)).length, 0);
  });
});

it('a long address stands under the name of its project, and can still be pressed', async () => {
  const url = 'https://github.com/alexr/an-address-that-is-much-too-long-to-stand-beside-the-name-of-the-project-it-belongs-to';
  const name = 'Harbour, an open-source dashboard for message queues';
  const content = { ...CONTENT, projects: [{ ...CONTENT.projects[0], name, url }] };
  for (const templateId of ['harvard-ats-clean', 'modern-split', 'photo-navy']) {
    const { pages, pageMap } = await print(cvOn(templateId, content));
    const field = (key: string) => pageMap.fields.find((found) => found.key === `field/item/projects/${id(7)}/${key}`)!;
    assert.ok(field('name').y + field('name').height <= field('url').y + 0.5, templateId);
    assert.ok(Math.abs(field('name').x - field('url').x) < 0.5, templateId);
    assert.ok(pages.flatMap((page) => page.links).includes(url), templateId);
  }
});
