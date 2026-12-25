/**
 * What this device sent of each letter. An answer can be lost, or the page left while a save is
 * under way: the server is then newer than the version we know, although nobody else touched it.
 */

import type { CoverLetterDetail } from '@/contracts/cover-letter.contract';
import { payloadFingerprint } from '@/lib/payload-fingerprint';
import { completeLetterContent } from '@/lib/workspace/complete-content';

type Text = Pick<CoverLetterDetail, 'title' | 'designConfig' | 'content'>;

/** Sorted keys and no empty ones: the database keeps neither. */
const stable = (_key: string, value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(
        Object.entries(value)
          .filter(([, entry]) => entry !== null && entry !== undefined)
          .sort(([a], [b]) => (a < b ? -1 : 1)),
      )
    : value;

/** Of the whole content, as the editor has it. A blank title is not sent, so the server keeps its own. */
const fingerprint = ({ title, designConfig, content }: Text, withTitle = true) =>
  payloadFingerprint(JSON.stringify([withTitle ? title.trim() : '', designConfig ?? {}, completeLetterContent(content)], stable));

const MAX_WRITES = 20;

export interface LetterWrites {
  /** Call it before a text is sent. */
  note: (letter: Text) => void;
  /** The server answered. A text it took makes the earlier ones impossible; a refused one never arrived. */
  settle: (letter: Text, isTaken: boolean) => void;
  /** Whether the server's letter is one that was sent from here. */
  has: (server: Text) => boolean;
  list: () => string[];
}

/**
 * The texts sent of one open letter. `earlier` is what its draft carries from before: the open
 * text was made from all of them, so none is somebody else's change. Nor is the `server`'s letter
 * it was opened from: that gets a new version when only its sharing changes.
 */
export function createLetterWrites(earlier: readonly string[] = [], server?: Text): LetterWrites {
  /** What the server had last, as far as is known; first in the list, and apart from its limit. */
  let known = server ? fingerprint(server) : earlier[0];
  let sent = earlier.filter((print) => print !== known);
  const without = (print: string) => sent.filter((other) => other !== print);
  const list = () => (known === undefined ? sent : [known, ...sent]);
  return {
    note: (letter) => {
      const print = fingerprint(letter);
      if (print !== known) sent = [...without(print), print].slice(-MAX_WRITES);
    },
    settle: (letter, isTaken) => {
      const print = fingerprint(letter);
      if (isTaken) known = print;
      sent = isTaken ? [] : without(print);
    },
    has: (letter) => list().some((print) => print === fingerprint(letter) || print === fingerprint(letter, false)),
    list,
  };
}
