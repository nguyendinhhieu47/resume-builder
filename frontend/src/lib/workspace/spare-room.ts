/**
 * Room for documents in a browser storage that is full. Chats with the AI give way: first the
 * plain messages of all CVs, then those that hold the only copy of what a CV said before.
 */

import { WORKSPACE_KEYS, type WorkspaceScope } from './storage.ts';

interface Message {
  proposals?: Array<{ status?: string; undos?: Array<{ isUndone?: boolean }> }>;
}

/** A proposal's record can hold the only copy of what the CV said before; a dismissed one is done with. */
export const holdsOriginal = ({ proposals }: Message): boolean =>
  Boolean(proposals?.some(({ status, undos }) => undos?.some(({ isUndone }) => !isUndone || status !== 'rejected')));

/**
 * What to keep of the chats, less with every step; null is nothing. A chat that is empty was
 * cleared by the person, and other tabs go by that (`wasCleared`): it stays, while one that made
 * room is left out.
 */
function lessAndLess(raw: string): Array<string | null> {
  const chats = Object.entries(JSON.parse(raw) as Record<string, Message[]>);
  const cleared = chats.filter(([, chat]) => chat.length === 0);
  const originals = chats
    .map(([id, chat]): [string, Message[]] => [id, chat.filter(holdsOriginal)])
    .filter(([id, chat]) => chat.length > 0 || cleared.some(([other]) => other === id));
  return [originals, cleared, []].map((left) => (left.length > 0 ? JSON.stringify(Object.fromEntries(left)) : null));
}

/**
 * Tries `write`, which found no room, again with fewer chats. They come back when that was of no
 * use. Only for text that is stored nowhere else: a chat can hold the last copy of an original.
 */
export function writeWithSpareRoom({ prefix, storage }: WorkspaceScope, write: () => boolean): boolean {
  const key = prefix + WORKSPACE_KEYS.aiChatHistory;
  try {
    const chats = storage?.getItem(key);
    if (!storage || !chats) return false;
    let size = chats.length;
    for (const left of lessAndLess(chats)) {
      if ((left?.length ?? 0) >= size) continue;
      size = left?.length ?? 0;
      if (left) storage.setItem(key, left);
      else storage.removeItem(key);
      if (write()) return true;
    }
    storage.setItem(key, chats);
  } catch {
    // Blocked storage, or not our data.
  }
  return false;
}
