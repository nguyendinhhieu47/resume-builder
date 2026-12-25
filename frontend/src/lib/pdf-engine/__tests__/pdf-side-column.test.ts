import './load-tsx.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';

import type { CvDetail } from '@/contracts/cv.contract';
import { splitDetailLines } from '../contact-items.ts';
import { lineRoom } from '../contact-layout.ts';
import { visiblePillBg } from '../pdf-theme.ts';
import { templateSidebarKeys } from '../photo-layout.ts';
import { TEMPLATE_SPECS } from '../template-specs.ts';
import { buildWideTestFont } from './wide-test-font.ts';

const { generateResumePdfWithPageMap } = await import('../resume-pdf-document.tsx');
const MOCK_CV: CvDetail = JSON.parse(readFileSync(new URL('../../../mocks/cv.mock.json', import.meta.url), 'utf8'));

// The real engine and fonts, from the files the site serves. Only the Chinese, Japanese and Korean
// fonts are not among them.
const realFetch = globalThis.fetch;
const wideFont = buildWideTestFont();
before(() => {
  globalThis.fetch = async (url) =>
    String(url).startsWith('/api/fonts/cjk-')
      ? new Response(new Uint8Array(wideFont), { headers: { 'Content-Type': 'font/ttf' } })
      : new Response(readFileSync(new URL(`../../../../public${url}`, import.meta.url)), {
      headers: { 'Content-Type': String(url).endsWith('.wasm') ? 'application/wasm' : 'font/ttf' },
    });
});
after(() => {
  globalThis.fetch = realFetch;
});

const MARGIN_MM = 15;
const CERT = '00000000-0000-4000-8000-000000000001';
const AWARD = '00000000-0000-4000-8000-000000000002';

const cvOn = (templateId: string, fontSize = 10): CvDetail => ({
  ...MOCK_CV,
  templateId,
  designConfig: { paperSize: 'a4', fontSize, lineHeight: 0.62, marginMm: MARGIN_MM },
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

/** Certificates and awards as people write them, with nothing to break at but the characters. */
const WIDE_TEXTS = {
  Chinese: {
    title: '计算机技术与软件专业技术资格（高级）系统架构设计师',
    issuer: '工业和信息化部教育与考试中心全国计算机考试',
    description: '全国计算机技术与软件专业技术资格考试中级',
  },
  Japanese: {
    title: '応用情報技術者試験「データベーススペシャリスト」合格',
    issuer: '独立行政法人情報処理推進機構試験センター',
    description: 'クラウドインフラストラクチャー設計および運用自動化',
  },
  Korean: {
    title: '정보처리기사 국가기술자격 취득',
    issuer: '한국산업인력공단 정보처리기술사시험관리위원회',
    description: '고용노동부가 인정하는 국가기술자격증서발급확인',
  },
};

const wideCvOn = (templateId: string, fontSize: number, text: (typeof WIDE_TEXTS)['Chinese']): CvDetail => {
  const cv = cvOn(templateId, fontSize);
  return {
    ...cv,
    content: {
      ...cv.content,
      certifications: [{ id: CERT, ...text, date: '2023', hidden: false }],
      awards: [{ id: AWARD, title: text.title, awarder: text.issuer, date: '2016', url: '', description: '', hidden: false }],
      education: cv.content.education.map((entry) => ({ ...entry, institution: `${text.issuer}${text.description}` })),
    },
  };
};

/** Side column on the left and on the right, plain, tinted and full height. */
const WIDE_TEMPLATES = ['modern-split', 'monolith-dark', 'chikorita', 'photo-lavender', 'photo-burgundy'];

for (const [language, text] of Object.entries(WIDE_TEXTS)) {
  // The smallest and the largest font size the design panel allows.
  for (const fontSize of [8.5, 13]) {
    test(`${language} text at ${fontSize}pt stays in its column`, async () => {
      for (const templateId of WIDE_TEMPLATES) {
        const spec = TEMPLATE_SPECS[templateId];
        const { pageMap } = await generateResumePdfWithPageMap(wideCvOn(templateId, fontSize, text));
        const pageWidth = pageMap.pages[0].width;
        const margin = Math.round(MARGIN_MM * 2.83465);
        const gap = spec.sidebarBleed ? 28 : 14;
        const side = ((pageWidth - margin * 2 - gap) * spec.sidebarWidthPct) / 100;
        const isRight = spec.defaultSidebarSide === 'right';
        const [sideLeft, sideRight] = isRight ? [pageWidth - margin - side, pageWidth - margin] : [margin, margin + side];
        const sideKeys = [...templateSidebarKeys(spec)];
        const inSide = (key: string) => sideKeys.some((section) => key.startsWith(`field/item/${section}/`));
        const outside = pageMap.fields
          .filter(({ key }) => inSide(key))
          .filter(({ x, width }) => x < sideLeft - 1 || x + width > sideRight + 1);
        assert.deepEqual(outside.map(({ key }) => key), [], `${templateId}: outside the side column`);

        const [mainLeft, mainRight] = isRight ? [margin, sideLeft - gap] : [sideRight + gap, pageWidth - margin];
        const pushed = pageMap.fields
          .filter(({ key }) => /^field\/(item|highlight)\//.test(key) && !inSide(key))
          .filter(({ x, width }) => x < mainLeft - 1 || x + width > mainRight + 1);
        assert.deepEqual(pushed.map(({ key }) => key), [], `${templateId}: outside the main column`);
      }
    });
  }
}

test('a lone link or description in the side column wraps, and starts at the left like its neighbours', async () => {
  const cv = cvOn('modern-split');
  const lone = async (detail: { issuer: string; description: string }) => {
    const { pageMap } = await generateResumePdfWithPageMap({
      ...cv,
      content: { ...cv.content, certifications: [{ id: CERT, title: 'Data Analytics', date: '2023', hidden: false, ...detail }] },
    });
    const rightEdge = pageMap.pages[0].width - MARGIN_MM * 2.83465;
    assert.deepEqual(pageMap.fields.filter(({ x, width }) => x + width > rightEdge + 1).map(({ key }) => key), []);
    return (name: string) => pageMap.fields.find(({ key }) => key === `field/item/certifications/${CERT}/${name}`);
  };
  const link = await lone({ issuer: 'https://www.coursera.example.org/verify/professional/8841203', description: '' });
  assert.ok((link('issuer')?.height ?? 0) > 20, 'the link takes more than one line');
  const alone = await lone({ issuer: '', description: 'Score 96' });
  assert.ok(Math.abs((alone('description')?.x ?? 0) - (alone('title')?.x ?? 99)) < 0.5, 'the description starts under the title');
});

const room = lineRoom(130, 9, 'sans');

test('only a very long word gets a line of its own', () => {
  assert.deepEqual(splitDetailLines('Score 96 of 100', room), [['Score 96 of 100']]);
  const lines = splitDetailLines('See https://credentials.example.com/8841203 for proof', room);
  assert.deepEqual(lines.map((pieces) => pieces.join('')), ['See', 'https://credentials.example.com/8841203', 'for proof']);
  assert.deepEqual(lines.map((pieces) => pieces.length > 1), [false, true, false]);
});

test('a word that is short in letters but too wide for the column is split as well', () => {
  assert.equal(splitDetailLines('WWWWWWWWWWWWWWWWWWWWWW', lineRoom(100, 13, 'sans'))[0].length > 1, true);
});

test('Chinese and Japanese are left to the engine, Korean is broken at its spaces', () => {
  const chinese = '全国计算机技术与软件专业技术资格（中级），北京。';
  assert.deepEqual(splitDetailLines(chinese, room), [[chinese]]);
  assert.deepEqual(splitDetailLines('고용노동부가 인정하는 국가기술자격 정보처리기사', lineRoom(110, 9, 'sans')), [
    ['고용노동부가 인정하는'],
    ['국가기술자격'],
    ['정보처리기사'],
  ]);
});

test('a pill in the colour of its column turns white, any other keeps its colour', () => {
  assert.equal(visiblePillBg('#e8e7f9', '#e0e7ff'), '#ffffff');
  assert.equal(visiblePillBg('#ffedd5', '#f3efe9'), '#ffedd5');
});
