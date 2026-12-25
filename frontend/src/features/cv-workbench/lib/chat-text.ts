/** Small text decisions of the AI chat, without React. */

export const MENTIONS = [
  'summary', 'experience', 'projects', 'skills', 'education', 'design', 'jd', 'cover_letter', 'tracker',
] as const;
export type Mention = (typeof MENTIONS)[number];

/** The @word being typed at the caret. */
export function mentionAt(text: string, caret: number): { start: number; query: string } | null {
  const match = /(?:^|\s)@(\w*)$/.exec(text.slice(0, caret));
  return match && { start: caret - match[1].length - 1, query: match[1].toLowerCase() };
}

/** What the @word can become. A finished one needs no menu, so Enter sends. */
export const mentionsFor = (query: string): Mention[] =>
  MENTIONS.filter((handle) => handle.startsWith(query) && handle !== query);

/** Text that got too long loses the end of what was just put in at the caret, not what follows it. */
export function fitText(text: string, max: number, caret = text.length): { text: string; isCut: boolean } {
  if (text.length <= max) return { text, isCut: false };
  const rest = text.slice(caret);
  // A cut inside an emoji would leave a broken character.
  const head = text.slice(0, Math.max(0, max - rest.length)).replace(/[\uD800-\uDBFF]$/, '');
  return { text: (head + rest).slice(0, max), isCut: true };
}

/** Close enough to the end to be following the conversation. */
export function isNearEnd(box: { scrollTop: number; clientHeight: number; scrollHeight: number }): boolean {
  return box.scrollHeight - box.scrollTop - box.clientHeight <= 64;
}

export interface TextPart {
  kind: 'text' | 'bold' | 'code' | 'mention';
  text: string;
}

export interface TextLine {
  kind: 'text' | 'quote' | 'note';
  parts: TextPart[];
}

const TOKENS = new RegExp(`\\*\\*([^*]+)\\*\\*|\`([^\`]+)\`|(?<![\\w@.])(@(?:${MENTIONS.join('|')})\\b)`, 'g');

function partsOf(line: string): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  for (const match of line.matchAll(TOKENS)) {
    if (match.index > at) parts.push({ kind: 'text', text: line.slice(at, match.index) });
    const [whole, bold, code, mention] = match;
    parts.push(bold ? { kind: 'bold', text: bold } : code ? { kind: 'code', text: code } : { kind: 'mention', text: mention });
    at = match.index + whole.length;
  }
  if (at < line.length) parts.push({ kind: 'text', text: line.slice(at) });
  return parts;
}

/** The little Markdown the assistant writes. Anything else is shown as it came. */
export function parseMessage(text: string): TextLine[] {
  return text.split('\n').map((line) => {
    if (line.startsWith('> ')) return { kind: 'quote', parts: partsOf(line.slice(2)) };
    const note = /^_(.+)_$/.exec(line.trim());
    return note ? { kind: 'note', parts: partsOf(note[1]) } : { kind: 'text', parts: partsOf(line) };
  });
}
