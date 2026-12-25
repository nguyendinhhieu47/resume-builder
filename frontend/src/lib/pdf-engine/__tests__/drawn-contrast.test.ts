import './load-tsx.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import * as forme from '@formepdf/react';

import type { CvDetail } from '@/contracts/cv.contract';
import { NODE_FIELD_PREFIX, collectFormeSourceAndFieldMap } from '../page-map.ts';
import { templateSidebarKeys } from '../photo-layout.ts';
import { resolvePdfPalette } from '../pdf-theme.ts';
import { contrastRatio } from '../template-colors.ts';
import { TEMPLATE_SPECS } from '../template-specs.ts';

const { buildResumeFormeDocument } = await import('../resume-pdf-document.tsx');
const MOCK_CV: CvDetail = JSON.parse(readFileSync(new URL('../../../mocks/cv.mock.json', import.meta.url), 'utf8'));

/** The sample CV with every section and field filled in, so that every ink is used. */
function fullCv(templateId: string, primaryColor?: string): CvDetail {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const { content } = MOCK_CV;
  return {
    ...MOCK_CV,
    templateId,
    designConfig: primaryColor ? { paperSize: 'a4', fontSize: 10, lineHeight: 0.62, marginMm: 15, primaryColor } : undefined,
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

/** One skill of level 3 out of 5, drawn as five dots: three filled, two empty. */
interface DrawnLevel {
  fill: string;
  track: string;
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
function drawnTexts(templateId: string, primaryColor?: string): DrawnText[] {
  return readDrawing(templateId, fullCv(templateId, primaryColor), primaryColor).texts;
}

/** The dots of the skills. A person can choose dots on every template; bars use the same two colours. */
function drawnLevels(templateId: string, primaryColor?: string): DrawnLevel[] {
  const cv = fullCv(templateId, primaryColor);
  const { levels } = readDrawing(templateId, {
    ...cv,
    designConfig: { paperSize: 'a4', fontSize: 10, lineHeight: 0.62, marginMm: 15, primaryColor, skillStyle: 'dots' },
    content: { ...cv.content, skills: cv.content.skills.map((skill) => ({ ...skill, level: 3 })) },
  }, primaryColor);
  return levels;
}

function readDrawing(templateId: string, cv: CvDetail, primaryColor?: string): { texts: DrawnText[]; levels: DrawnLevel[] } {
  const root: ReactElement = buildResumeFormeDocument({
    cv,
    docLang: 'en',
    fontCategory: 'sans',
    fontFamily: 'Any',
    fonts: [],
    labels: {},
  });
  const { sourceMap } = collectFormeSourceAndFieldMap(root);
  const texts: DrawnText[] = [];
  const levels: DrawnLevel[] = [];
  const spec = TEMPLATE_SPECS[templateId];
  // The stripe behind a full-height side column takes an own accent with it.
  const stripe = resolvePdfPalette(templateId, primaryColor).sidebarBg;

  const tagOf = (node: ReactElement): string | undefined => {
    const file = sourceMap.get(node)?.file;
    return file?.startsWith(NODE_FIELD_PREFIX) ? file.slice(NODE_FIELD_PREFIX.length).split('|')[0] : undefined;
  };
  /** Sections whose heading is drawn somewhere inside `node`. */
  const sectionsIn = (node: ReactNode): string[] => {
    if (Array.isArray(node)) return node.flatMap(sectionsIn);
    if (!isValidElement(node)) return [];
    const heading = tagOf(node)?.match(/^field\/sectionTitle\/(.+)$/)?.[1];
    return heading ? [heading] : sectionsIn((node.props as { children?: ReactNode }).children);
  };
  const sideKeys = new Set<string>(spec.columns === 2 ? templateSidebarKeys(spec) : []);
  /** The side column holds every section of the side list and no other. */
  const sideCount = sectionsIn(root).filter((key) => sideKeys.has(key)).length;
  const isSideColumn = (node: ReactElement): boolean => {
    const inside = sectionsIn(node);
    return sideCount > 0 && inside.length === sideCount && inside.every((key) => sideKeys.has(key));
  };
  let sideColumns = 0;

  const walk = (node: ReactNode, around: Surroundings): void => {
    if (Array.isArray(node)) return node.forEach((child) => walk(child, around));
    if (typeof node === 'string' || typeof node === 'number') {
      if (!String(node).trim()) return;
      // The number or the hashes in front of a heading, and the prompt in front of a name, are as large as it.
      const field = around.field === 'untagged' && /^(\d\d \/|##|>) $/.test(String(node)) ? 'sectionTitle/prefix' : around.field;
      texts.push({ field, ink: around.ink, paper: around.box ?? around.page });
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
    if (spec.sidebarBleed && stripe && sideColumns === 0 && isSideColumn(node)) {
      next.page = stripe;
      sideColumns += 1;
    }
    if (typeof props.style?.color === 'string') next.ink = props.style.color;
    if (node.type !== forme.Page && typeof props.style?.backgroundColor === 'string') next.box = props.style.backgroundColor;
    const key = tagOf(node);
    if (key) {
      next.field = key.replace(/^field\//, '').replace(/^(item|highlight)\/([^/]+)\/[^/]+\//, '$1/$2/');
    }
    const dots = [props.children].flat(2).flatMap((child) => {
      const style = isValidElement(child) ? (child.props as { style?: Record<string, unknown> }).style : undefined;
      return style?.width === 5.5 && style.height === 5.5 ? [String(style.backgroundColor)] : [];
    });
    if (next.field === 'item/skills/visual' && dots.length === 5) levels.push({ fill: dots[0], track: dots[4], paper: next.box ?? next.page });
    walk(props.children, next);
  };
  walk(root, { ink: '#000000', page: '#ffffff', field: 'untagged' });
  assert.equal(sideColumns, spec.sidebarBleed && stripe ? 1 : 0, 'full-height side columns found');
  return { texts, levels };
}

/** The name and the section headings are large or bold display text. */
function minimumFor(field: string): number {
  return field === 'header/fullName' || field.startsWith('sectionTitle/') ? 3 : 4.5;
}

for (const templateId of Object.keys(TEMPLATE_SPECS)) {
  test(`${templateId}: every text can be read on what is behind it`, () => {
    const texts = drawnTexts(templateId);
    assert.ok(texts.length > 60, `only ${texts.length} texts found`);
    const pale = texts
      .map((text) => ({ ...text, ratio: contrastRatio(text.ink, text.paper) }))
      .filter(({ field, ratio }) => ratio < minimumFor(field))
      .map(({ field, ink, paper, ratio }) => `${field}: ${ink} on ${paper} is ${ratio.toFixed(2)}`);
    assert.deepEqual([...new Set(pale)], []);
  });
}

/** The accents the design panel offers, read from its source: `lib` must not import a feature. */
const PANEL_ACCENTS =
  readFileSync(new URL('../../../features/cv-workbench/components/design/design-colors.ts', import.meta.url), 'utf8').match(/#[0-9a-f]{6}/gi) ?? [];

/** Accents a person can also type: middle tones, pure and pale yellow, very pale, near-black, black, middle grey. */
const OTHER_ACCENTS = ['#10b981', '#d97706', '#ef4444', '#3b82f6', '#7f9a7e', '#facc15', '#ffff00', '#fef08a', '#f6dfe4', '#fefcfc', '#0b0b0f', '#000000', '#777777'];

const OWN_ACCENTS = [...new Set([...PANEL_ACCENTS.map((hex) => hex.toLowerCase()), ...OTHER_ACCENTS])];

for (const templateId of Object.keys(TEMPLATE_SPECS)) {
  test(`${templateId}: every text can be read in any accent colour a person picks`, () => {
    assert.ok(PANEL_ACCENTS.length >= 8, 'the accents of the design panel were not found');
    const pale = OWN_ACCENTS.flatMap((pick) =>
      drawnTexts(templateId, pick)
        .map((text) => ({ ...text, ratio: contrastRatio(text.ink, text.paper) }))
        .filter(({ field, ratio }) => ratio < minimumFor(field))
        .map(({ field, ink, paper, ratio }) => `${pick} ${field}: ${ink} on ${paper} is ${ratio.toFixed(2)}`)
    );
    assert.deepEqual([...new Set(pale)], []);
  });
}

/** The filled part of a skill level has to stand out from the empty part by 2:1, or as much as in the template's own colours. */
for (const templateId of Object.keys(TEMPLATE_SPECS)) {
  test(`${templateId}: the level of a skill can be read in any accent colour a person picks`, () => {
    const [own] = drawnLevels(templateId);
    assert.ok(own, 'no skill level found');
    const minimum = Math.min(2, contrastRatio(own.fill, own.track));
    const unclear = OWN_ACCENTS.flatMap((pick) => {
      const levels = drawnLevels(templateId, pick);
      assert.ok(levels.length > 0, `no skill level found with ${pick}`);
      return levels
        .filter(({ fill, track, paper }) => contrastRatio(fill, track) < minimum || contrastRatio(fill, paper) <= contrastRatio(track, paper))
        .map(({ fill, track, paper }) => `${pick}: ${fill} beside ${track} on ${paper} is ${contrastRatio(fill, track).toFixed(2)}, minimum ${minimum.toFixed(2)}`);
    });
    assert.deepEqual([...new Set(unclear)], []);
  });
}
