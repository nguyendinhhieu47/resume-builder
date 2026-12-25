/**
 * @file model-text.ts
 * @description The built-in rules, which answer when no AI is chosen, turn a line of the CV into a
 * model sentence. A person could apply that without noticing. So every text that is not from their
 * CV is marked as a model, and as one with blanks where the rules left a figure or a result to the
 * person ("cutting costs by [X%]").
 */

import type { AiChatEvent } from '../../../contracts/ai.contract.ts';

const BLANK = /\[[^[\]\n]+\]/;

const textsIn = (value: unknown): string[] => {
  if (typeof value === 'string') return [value];
  return value && typeof value === 'object' ? Object.values(value).flatMap(textsIn) : [];
};

/** Passes the answer on, with marks on what the built-in rules wrote. The answer of an AI stays as it is. */
export async function* withModelMarks(
  events: AsyncIterable<AiChatEvent>,
  content: unknown,
): AsyncGenerator<AiChatEvent> {
  const own = textsIn(content);

  const marksOf = ({ kind, payload, before }: NonNullable<AiChatEvent['proposal']>) => {
    // The settings of the page are no text.
    if (kind === 'update_design') return {};
    // Lines that were not rewritten, ids and dates are those of the CV.
    const kept = new Set([...own, ...textsIn(before)]);
    const added = textsIn(payload).filter((text) => !kept.has(text));
    return {
      isModelText: added.length > 0 || undefined,
      hasBlanks: added.some((text) => BLANK.test(text)) || undefined,
    };
  };

  /** The line that is still coming in: the chat knows a quoted sentence by how its line begins. */
  let line = '';
  for await (const event of events) {
    if (event.provider === 'builtin' && event.type === 'delta') {
      const text = line + (event.delta ?? '');
      const end = text.lastIndexOf('\n') + 1;
      line = text.slice(end);
      if (end > 0) yield { ...event, delta: text.slice(0, end) };
      continue;
    }
    if (line) yield { type: 'delta', delta: line, provider: 'builtin' };
    line = '';
    const proposal = event.provider === 'builtin' && event.proposal;
    yield proposal ? { ...event, proposal: { ...proposal, ...marksOf(proposal) } } : event;
  }
  if (line) yield { type: 'delta', delta: line, provider: 'builtin' };
}
