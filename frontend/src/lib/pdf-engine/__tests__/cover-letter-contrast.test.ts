import './load-tsx.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import * as forme from '@formepdf/react';

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { contrastRatio } from '../template-colors.ts';

const { CoverLetterTree } = await import('../cover-letter-pdf-document.tsx');

const letterIn = (primaryColor?: string): CoverLetterDetail => ({
  id: '1',
  docType: 'cover_letter',
  title: 'Letter',
  slug: 'letter',
  templateId: 'harvard-ats-clean',
  designConfig: primaryColor ? { paperSize: 'a4', fontSize: 10.5, lineHeight: 1.5, marginMm: 20, primaryColor } : undefined,
  content: {
    sender: { fullName: 'Alex Mercer', title: 'Architect', email: 'alex@example.com', phone: '', location: '', website: '' },
    recipient: { name: 'Dana Whitfield', title: 'VP', company: 'Hyperscale', address: 'Oakland' },
    date: '2026-01-01',
    subject: 'Platform role',
    greeting: 'Dear Dana,',
    paragraphs: ['First.', 'Second.'],
    signOff: 'Sincerely,',
  },
  isPublic: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

/** Ink of every text of the letter (all on white paper), and the colour of its line. */
function drawn(primaryColor?: string): { inks: Map<string, string>; line?: string } {
  const inks = new Map<string, string>();
  let line: string | undefined;
  const walk = (node: ReactNode, ink: string): void => {
    if (Array.isArray(node)) return node.forEach((child) => walk(child, ink));
    if (!isValidElement(node)) return;
    const { children, style } = (node as ReactElement<{ children?: ReactNode; style?: { color?: string; borderColor?: string } }>).props;
    if (style?.borderColor) line = style.borderColor;
    const own = style?.color ?? ink;
    if (node.type === forme.Text) inks.set([children].flat().join(''), own);
    else walk(children, own);
  };
  walk(CoverLetterTree({ letter: letterIn(primaryColor), fontCategory: 'serif', fontFamily: 'Any', fonts: [] }), '#000000');
  return { inks, line };
}

test('every text of a letter can be read in any accent colour, and the line keeps the colour as picked', () => {
  for (const pick of ['#0ea5e9', '#059669', '#10b981', '#facc15', '#ffff00', '#fef08a', '#fefcfc', '#0b0b0f', '#777777']) {
    const { inks, line } = drawn(pick);
    assert.ok(inks.has('Architect') && inks.has('RE: Platform role'), [...inks.keys()].join());
    const pale = [...inks].filter(([, ink]) => contrastRatio(ink, '#ffffff') < 4.5);
    assert.deepEqual(pale, [], pick);
    assert.equal(line, pick);
  }
});

test('a letter without an own accent, or with a readable one, keeps that colour', () => {
  assert.equal(drawn().inks.get('Architect'), '#1e293b');
  assert.equal(drawn('#4c1d95').inks.get('RE: Platform role'), '#4c1d95');
});
