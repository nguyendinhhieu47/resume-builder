import './load-tsx.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import * as forme from '@formepdf/react';

import type { CvDetail } from '@/contracts/cv.contract';
import { NODE_FIELD_PREFIX, collectFormeSourceAndFieldMap } from '../page-map.ts';
import { contrastRatio } from '../template-colors.ts';
import { TEMPLATE_SPECS } from '../template-specs.ts';

const { buildResumeFormeDocument } = await import('../resume-pdf-document.tsx');
const MOCK_CV: CvDetail = JSON.parse(readFileSync(new URL('../../../mocks/cv.mock.json', import.meta.url), 'utf8'));

/** The sample CV with every section and field filled in, so that every ink is used. */
function fullCv(templateId: string): CvDetail {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const { content } = MOCK_CV;
  return {
    ...MOCK_CV,
    templateId,
    designConfig: undefined,
    content: {
      ...content,
      certifications: [{ id: id(1), title: 'CKA', issuer: 'CNCF', date: '2023', description: 'Score 96', hidden: false }],
      awards: [{ id: id(2), title: 'Best paper', awarder: 'ACM', date: '2016', url: 'https://acm.example.org', description: 'First of 90.', hidden: false }],
      volunteer: [{ id: id(3), organization: 'Code Club', position: 'Mentor', location: 'Oakland', startDate: '2018', endDate: null, isCurrentRole: true, highlights: ['Coached 20 students.'], hidden: false }],
      languages: [{ id: id(4), language: 'English', fluency: 'native', hidden: false }],
      interests: [{ id: id(5), name: 'Cycling', keywords: ['Road'], hidden: false }],
      references: [{ id: id(6), name: 'Dana Whitfield', position: 'VP', company: 'Hyperscale', email: 'dana@example.com', phone: '+1 555 010', description: 'Managed me.', hidden: false }],
    },
  };
}

interface DrawnText {
  /** Field the text belongs to, without the entry id: `item/certifications/issuer`. */
  field: string;
  ink: string;
  paper: string;
}

interface Surroundings {
  ink: string;
  /** Colour of the nearest box painted behind the text. */
  box?: string;
  /** Colour of the page there: a full-height side column is painted on the page, not in a box. */
  page: string;
  field: string;
}

const PRIMITIVES = new Set<unknown>(Object.values(forme));

/** Every text of a CV with the colour it is really drawn on. */
function drawnTexts(templateId: string): DrawnText[] {
  const root: ReactElement = buildResumeFormeDocument({
    cv: fullCv(templateId),
    docLang: 'en',
    fontCategory: 'sans',
    fontFamily: 'Any',
    fonts: [],
    labels: {},
  });
  const { sourceMap } = collectFormeSourceAndFieldMap(root);
  const texts: DrawnText[] = [];
  const spec = TEMPLATE_SPECS[templateId];

  const walk = (node: ReactNode, around: Surroundings): void => {
    if (Array.isArray(node)) return node.forEach((child) => walk(child, around));
    if (typeof node === 'string' || typeof node === 'number') {
      if (!String(node).trim()) return;
      texts.push({ field: around.field, ink: around.ink, paper: around.box ?? around.page });
      return;
    }
    if (!isValidElement(node)) return;
    const props = node.props as { children?: ReactNode; backgroundImage?: string; style?: Record<string, unknown> };
    if (typeof node.type === 'function' && !PRIMITIVES.has(node.type)) {
      return walk((node.type as (p: unknown) => ReactNode)(props), around);
    }
    const next = { ...around };
    if (node.type === forme.Fixed) next.field = 'page number';
    // The engine paints a page only from an image; the `backgroundColor` of `Page` draws nothing.
    if (node.type === forme.Page && props.backgroundImage) next.page = spec.colors.pageBg;
    if (spec.sidebarBleed && spec.colors.sidebarBg && props.style?.width === `${spec.sidebarWidthPct}%`) next.page = spec.colors.sidebarBg;
    if (typeof props.style?.color === 'string') next.ink = props.style.color;
    if (node.type !== forme.Page && typeof props.style?.backgroundColor === 'string') next.box = props.style.backgroundColor;
    const file = sourceMap.get(node)?.file;
    if (file?.startsWith(NODE_FIELD_PREFIX)) {
      const key = file.slice(NODE_FIELD_PREFIX.length).split('|')[0];
      next.field = key.replace(/^field\//, '').replace(/^(item|highlight)\/([^/]+)\/[^/]+\//, '$1/$2/');
    }
    walk(props.children, next);
  };
  walk(root, { ink: '#000000', page: '#ffffff', field: 'untagged' });
  return texts;
}

/**
 * Texts that are still too pale: more than a shade would have to change, and with it the look of CVs
 * people already have. The numbers are where they stand; they must not get worse.
 */
const KNOWN: Record<string, Record<string, number>> = {
  'photo-band': { 'header/title': 2.4, sectionTitle: 2.7, 'page number': 4.3 },
  'photo-elegant': { sectionTitle: 2.9 },
  'photo-graduate': { 'header/title': 2.9, 'item/skills/visual': 3.2 },
  'photo-sunrise': { 'header/title': 3.7 },
};

/** The name and the section headings are large or bold display text. */
function minimumFor(templateId: string, field: string): number {
  const kind = field.startsWith('sectionTitle/') ? 'sectionTitle' : field;
  return KNOWN[templateId]?.[kind] ?? (kind === 'header/fullName' || kind === 'sectionTitle' ? 3 : 4.5);
}

for (const templateId of Object.keys(TEMPLATE_SPECS)) {
  test(`${templateId}: every text can be read on what is behind it`, () => {
    const texts = drawnTexts(templateId);
    assert.ok(texts.length > 60, `only ${texts.length} texts found`);
    const pale = texts
      .map((text) => ({ ...text, ratio: contrastRatio(text.ink, text.paper) }))
      .filter(({ field, ratio }) => ratio < minimumFor(templateId, field))
      .map(({ field, ink, paper, ratio }) => `${field}: ${ink} on ${paper} is ${ratio.toFixed(2)}`);
    assert.deepEqual([...new Set(pale)], []);
  });
}
