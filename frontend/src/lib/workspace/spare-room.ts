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

/** The chats without their plain messages, or null when that leaves nothing. */
function originalsIn(raw: string): string | null {
  const chats = Object.entries(JSON.parse(raw) as Record<string, Message[]>)
    .map(([id, chat]) => [id, chat.filter(holdsOriginal)] as const)
    .filter(([, chat]) => chat.length > 0);
  return chats.length > 0 ? JSON.stringify(Object.fromEntries(chats)) : null;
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
    const originals = originalsIn(chats);
    if (originals && originals.length < chats.length) {
      storage.setItem(key, originals);
      if (write()) return true;
    }
    storage.removeItem(key);
    if (write()) return true;
    storage.setItem(key, chats);
  } catch {
    // Blocked storage, or not our data.
  }
  return false;
}
