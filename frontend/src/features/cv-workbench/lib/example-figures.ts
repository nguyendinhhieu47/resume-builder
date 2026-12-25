/**
 * @file example-figures.ts
 * @description The built-in rules, which answer when no AI is connected, turn a line of the CV into
 * a model sentence with figures they make up ("improving throughput by 35%"). A person could apply
 * that without noticing. So a figure that is not in their own line becomes a gap for them to fill in,
 * and every text that is not from their CV is marked as a model.
 */

import type { AiChatEvent } from '../../../contracts/ai.contract.ts';
import { normalizeLocale, type AppLocale } from '../../../i18n/locales.ts';
import { isObject } from './deep-equal.ts';

/** Goes into the CV, as the words of `pdf-labels.ts` do. */
const GAP: Record<AppLocale, string> = {
  vi: '[số liệu]',
  en: '[number]',
  'zh-CN': '[数字]',
  'zh-TW': '[數字]',
  ja: '[数値]',
  ko: '[수치]',
};

export interface Asked {
  content?: unknown;
  /** The part of the CV the question is about. */
  focus?: { text: string };
  targetJd?: string;
  locale?: string;
}

/** 35%, 99.95%, 2x, 1,200. Not P95. */
const FIGURE = /(?<![\p{L}\p{N}.,])\d+(?:[.,]\d+)*(?:\s?%|x(?!\p{L}))?(?![\p{L}\p{N}])/gu;

const figuresIn = (text: string) => new Set(text.match(FIGURE) ?? []);

const textsIn = (value: unknown): string[] => {
  if (typeof value === 'string') return [value];
  return value && typeof value === 'object' ? Object.values(value).flatMap(textsIn) : [];
};

/** The same value, with `change` done to every text in it. */
function mapTexts(value: unknown, change: (text: string) => string): unknown {
  if (typeof value === 'string') return change(value);
  if (Array.isArray(value)) return value.map((item) => mapTexts(item, change));
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapTexts(item, change)]));
}

/** Passes the answer on, with gaps in what the built-in rules made up. The answer of an AI stays as it is. */
export async function* withoutInventedFigures(
  events: AsyncIterable<AiChatEvent>,
  { content, focus, targetJd = '', locale }: Asked,
): AsyncGenerator<AiChatEvent> {
  const gap = GAP[normalizeLocale(locale)];
  const own = textsIn(content);
  const inCv = figuresIn([...own, targetJd].join('\n'));
  const inLine = focus?.text.trim() ? figuresIn(focus.text) : inCv;
  const fill = (text: string, known: Set<string>) => text.replace(FIGURE, (figure) => (known.has(figure) ? figure : gap));

  const checkProposal = (proposal: NonNullable<AiChatEvent['proposal']>) => {
    // Lines that were not rewritten, ids and dates are those of the CV.
    const kept = new Set([...own, ...textsIn(proposal.before)]);
    let hasExamples = false;
    let isModelText = false;
    const payload = Object.fromEntries(
      Object.entries(proposal.payload).map(([key, value]) => {
        // Only a line of a job or a project is a rewrite of the line that was asked about.
        const known = proposal.kind === 'patch_content' && Array.isArray(value) ? inLine : inCv;
        const checked = mapTexts(value, (text) => {
          if (kept.has(text)) return text;
          const next = fill(text, known);
          hasExamples ||= next !== text;
          // The settings of the page are no text.
          isModelText ||= proposal.kind !== 'update_design';
          return next;
        });
        return [key, checked];
      }),
    );
    return { ...proposal, payload, hasExamples: hasExamples || undefined, isModelText: isModelText || undefined };
  };

  /** The line that is still coming in: a figure can arrive in two pieces. */
  let line = '';
  // The model sentence is quoted; what is around it are facts, such as the score.
  const checkLine = (text: string) => (text.startsWith('>') ? fill(text, inLine) : text);

  for await (const event of events) {
    if (event.provider === 'builtin' && event.type === 'delta') {
      const lines = (line + (event.delta ?? '')).split('\n');
      line = lines.pop() ?? '';
      if (lines.length > 0) yield { ...event, delta: lines.map((text) => `${checkLine(text)}\n`).join('') };
      continue;
    }
    if (line) yield { type: 'delta', delta: checkLine(line), provider: 'builtin' };
    line = '';
    const isBuiltin = event.provider === 'builtin' && event.proposal;
    yield isBuiltin ? { ...event, proposal: checkProposal(isBuiltin) } : event;
  }
  if (line) yield { type: 'delta', delta: checkLine(line), provider: 'builtin' };
}
