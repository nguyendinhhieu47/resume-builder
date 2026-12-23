import { FIELD_CODES, SEVERITY_BY_CODE, WRITING_LEXICON, WRITING_THRESHOLDS } from './lexicon.ts';
import type { LintField, WritingFinding, WritingFindingCode } from './types.ts';

const WORD_CHAR = /[\p{L}\p{N}\p{M}]/u;
const OPENER_STRIP = /[\s•\-–—*·]/u;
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

function phrasesOf(kind: keyof typeof WRITING_LEXICON): string[][] {
  const { vi, en } = WRITING_LEXICON[kind];
  return [...vi, ...en].map((p) => Array.from(p.normalize('NFC')));
}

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
  const isBoundary = (i: number) => i < 0 || i >= lower.length || !WORD_CHAR.test(lower[i]);

  const spans: Span[] = [];
  for (const kind of PHRASE_KINDS) {
    if (!codes.has(kind)) continue;
    for (const phrase of phrasesOf(kind)) {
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
    for (const phrase of phrasesOf('weakOpener')) {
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
    const words = nfc.trim().split(/\s+/).filter(Boolean).length;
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
