/**
 * @file section-headings.ts
 * @description Tells whether a line is the heading of a section, and of which one.
 */

import { allCvPdfLabels } from '../cv-pdf-labels.ts';
import { SECTION_ALIASES, type SectionKind } from './section-aliases.ts';

export const OWN_LABELS = allCvPdfLabels();

const SECTION_LOOKUP = (() => {
  const map = new Map<string, SectionKind>();
  for (const [kind, aliases] of Object.entries(SECTION_ALIASES) as [
    SectionKind,
    readonly string[],
  ][]) {
    for (const alias of aliases) {
      map.set(alias.toLowerCase(), kind);
    }
    for (const labels of OWN_LABELS) map.set(labels[kind].toLowerCase(), kind);
  }
  return map;
})();

export function detectHeading(line: string): SectionKind | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 68) return null;

  const isMarkdownHeading = /^#{1,3}\s+/.test(trimmed);
  let candidate = trimmed
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[\d]+\.\s*/, '')
    .replace(/^[-•▪▸*]+\s*/, '')
    .replace(/\*+/g, '')
    .replace(/[:：]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  if (!candidate) return null;
  const direct = SECTION_LOOKUP.get(candidate);
  if (direct) return direct;

  if (!isMarkdownHeading && /[.,;!?]$/.test(trimmed)) return null;

  candidate = candidate.replace(/&/g, 'and');
  for (const [alias, kind] of SECTION_LOOKUP.entries()) {
    if (candidate === alias.replace(/&/g, 'and')) return kind;
  }
  return null;
}
