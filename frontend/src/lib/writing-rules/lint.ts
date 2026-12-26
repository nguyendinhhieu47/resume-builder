import type { CvContent } from '@/contracts/cv.contract';
import { shownEntries } from '../cv-entries.ts';
import { FIELD_CODES, SEVERITY_BY_CODE, WRITING_LEXICON, WRITING_THRESHOLDS } from './lexicon.ts';
import type { LintField, WritingFinding, WritingFindingCode } from './types.ts';

const WORD_CHAR = /[\p{L}\p{N}\p{M}]/u;
// Whitespace is JS \s plus U+0085 (NEL); lint.go's isSpace uses the same set.
const OPENER_STRIP = /[\s\u0085•\-–—*·]/u;
const WHITESPACE_RUN = /[\s\u0085]+/u;
const PLACEHOLDER = new RegExp(`\\[[^\\[\\]\\n]{1,${WRITING_THRESHOLDS.placeholderMaxChars}}\\]`, 'gu');
const PHRASE_KINDS = ['buzzword', 'aiCliche', 'firstPerson'] as const;

interface Span {
  code: WritingFindingCode;
  start: number;
  end: number;
}

/** Lower-cases per code point, keeping positions one-to-one with the input. */
function lowerCodePoints(cps: string[]): string[] {
  return cps.map((c) => {
    const l = c.toLowerCase();
    return Array.from(l).length === 1 ? l : c;
  });
}

function matchesAt(lower: string[], at: number, phrase: string[]): boolean {
  if (at + phrase.length > lower.length) return false;
  for (let k = 0; k < phrase.length; k++) {
    if (lower[at + k] !== phrase[k]) return false;
  }
  return true;
}

type PhraseKind = keyof typeof WRITING_LEXICON;

/** Split once: the lint runs on every keystroke. */
const PHRASES = Object.fromEntries(
  (Object.keys(WRITING_LEXICON) as PhraseKind[]).map((kind) => {
    const { vi, en } = WRITING_LEXICON[kind];
    return [kind, [...vi, ...en].map((p) => p.normalize('NFC')).map((text) => ({ text, cps: Array.from(text) }))];
  }),
) as Record<PhraseKind, { text: string; cps: string[] }[]>;

/** Keeps the longest of overlapping spans that share a code. */
function dropOverlaps(spans: Span[]): Span[] {
  const byLength = [...spans].sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const kept: Span[] = [];
  for (const s of byLength) {
    if (!kept.some((k) => k.code === s.code && s.start < k.end && k.start < s.end)) kept.push(s);
  }
  return kept.sort((a, b) => a.start - b.start);
}

/** Finds writing-rule breaks in one CV text field. Never throws. */
export function lintText(text: string, field: LintField): WritingFinding[] {
  if (typeof text !== 'string' || !text.trim()) return [];
  const codes = new Set(FIELD_CODES[field] ?? []);
  const nfc = text.normalize('NFC');
  const cps = Array.from(nfc);
  const lower = lowerCodePoints(cps);
  const lowerText = lower.join('');
  const isBoundary = (i: number) => i < 0 || i >= lower.length || !WORD_CHAR.test(lower[i]);

  const spans: Span[] = [];
  for (const kind of PHRASE_KINDS) {
    if (!codes.has(kind)) continue;
    for (const { text: phraseText, cps: phrase } of PHRASES[kind]) {
      // Nearly always the end of it, and far quicker than the walk below.
      if (!lowerText.includes(phraseText)) continue;
      for (let i = 0; i + phrase.length <= lower.length; i++) {
        if (matchesAt(lower, i, phrase) && isBoundary(i - 1) && isBoundary(i + phrase.length)) {
          spans.push({ code: kind, start: i, end: i + phrase.length });
        }
      }
    }
  }

  if (codes.has('weakOpener')) {
    let start = 0;
    while (start < lower.length && OPENER_STRIP.test(lower[start])) start++;
    for (const { cps: phrase } of PHRASES.weakOpener) {
      if (matchesAt(lower, start, phrase) && isBoundary(start + phrase.length)) {
        spans.push({ code: 'weakOpener', start, end: start + phrase.length });
      }
    }
  }

  const findings: WritingFinding[] = dropOverlaps(spans).map((s) => ({
    code: s.code,
    severity: SEVERITY_BY_CODE[s.code],
    phrase: cps.slice(s.start, s.end).join(''),
  }));

  if (codes.has('placeholder')) {
    for (const m of nfc.matchAll(PLACEHOLDER)) {
      findings.push({ code: 'placeholder', severity: SEVERITY_BY_CODE.placeholder, phrase: m[0] });
    }
  }

  if (codes.has('tooLong')) {
    const words = nfc.split(WHITESPACE_RUN).filter(Boolean).length;
    if (words > WRITING_THRESHOLDS.tooLongWords) {
      findings.push({ code: 'tooLong', severity: SEVERITY_BY_CODE.tooLong, phrase: String(words) });
    }
  }

  const seen = new Set<string>();
  return findings.filter((f) => {
    const key = `${f.code}\u0000${f.phrase.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

type Entry = Record<string, unknown>;

interface FieldText {
  text: string;
  field: LintField;
  path: string;
  itemId?: string;
  hidden: boolean;
}

const BULLET_SECTIONS: readonly { key: string; field: LintField }[] = [
  { key: 'experience', field: 'bullet' },
  { key: 'projects', field: 'bullet' },
  { key: 'volunteer', field: 'bullet' },
  { key: 'education', field: 'educationBullet' },
];

function asEntry(v: unknown): Entry | null {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Entry) : null;
}

/** Every linted text field of a CV content object, with its location. Skips malformed values. */
function collectFields(content: unknown): FieldText[] {
  const root = asEntry(content);
  if (!root) return [];
  const out: FieldText[] = [];
  const lists = Object.fromEntries(
    BULLET_SECTIONS.map(({ key }) => [key, Array.isArray(root[key]) ? root[key] : []]),
  ) as unknown as CvContent;
  const shown = new Set<unknown>(Object.values(shownEntries(lists)).flat());

  const summary = asEntry(root.personalInfo)?.summary;
  if (typeof summary === 'string') {
    out.push({ text: summary, field: 'summary', path: 'personalInfo.summary', hidden: false });
  }

  for (const { key, field } of BULLET_SECTIONS) {
    const list = root[key];
    if (!Array.isArray(list)) continue;
    list.forEach((raw, i) => {
      const entry = asEntry(raw);
      if (!entry) return;
      const itemId = typeof entry.id === 'string' && entry.id ? entry.id : undefined;
      const hidden = !shown.has(raw);
      if (key === 'projects' && typeof entry.description === 'string') {
        out.push({ text: entry.description, field: 'projectDescription', path: `projects[${i}].description`, itemId, hidden });
      }
      if (!Array.isArray(entry.highlights)) return;
      entry.highlights.forEach((h, j) => {
        if (typeof h === 'string') out.push({ text: h, field, path: `${key}[${i}].highlights[${j}]`, itemId, hidden });
      });
    });
  }
  return out;
}

/**
 * Lints every in-scope field of a CV content object, tagging findings with `path` and `itemId`.
 * `shownOnly` leaves out the entries that are not on the pages.
 */
export function lintCvContent(content: unknown, { shownOnly = false } = {}): WritingFinding[] {
  return collectFields(content)
    .filter((f) => !shownOnly || !f.hidden)
    .flatMap(({ text, field, path, itemId }) =>
      lintText(text, field).map((f) => (itemId ? { ...f, path, itemId } : { ...f, path })),
    );
}

/** Unfilled `[placeholder]` count in fields that will be exported (hidden entries excluded). */
export function countExportPlaceholders(content: unknown): number {
  return collectFields(content)
    .filter((f) => !f.hidden)
    .reduce((n, { text, field }) => n + lintText(text, field).filter((f) => f.code === 'placeholder').length, 0);
}
