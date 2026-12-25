/**
 * @file document-moves.ts
 * @description Remembers which documents got another id when a guest's CVs were imported, and
 * tells an open editor right away. Kept with the guest data, so an old link still works after a
 * reload or in another tab. An account's are in `localStorage` whatever it answered to "remember
 * me": they are ids only, and another tab has to find what this one sent.
 */

import { readScopeJson, writeScopeRaw } from './scope-storage.ts';
import {
  getWorkspaceScope,
  registerWorkspaceCleanupHook,
  WORKSPACE_KEYS,
  type WorkspaceScope,
} from './storage.ts';

export interface DocumentMove {
  /** The id the document had. */
  id: string;
  /** The id it has now. */
  to: string;
  /** The server's `updatedAt` of the imported copy: what later edits have to be compared with. */
  updatedAt: string | null;
}

type Listener = (moves: DocumentMove[]) => void;

/** A list of entries with an `id`, so that switching shared-computer mode can merge it. */
export const movesScopeOf = (scope: WorkspaceScope): WorkspaceScope =>
  scope.kind === 'user' && typeof window !== 'undefined' ? { ...scope, storage: window.localStorage } : scope;

/** Also in memory: the browser storage may be full. */
const known = new Map<string, DocumentMove>();
const listeners = new Set<Listener>();
registerWorkspaceCleanupHook(() => known.clear());

function readStored(): DocumentMove[] {
  const stored = readScopeJson<unknown>(movesScopeOf(getWorkspaceScope()), WORKSPACE_KEYS.documentMoves, []);
  if (!Array.isArray(stored)) return [];
  return (stored as Array<DocumentMove | null>).filter(
    (m): m is DocumentMove => typeof m?.id === 'string' && typeof m.to === 'string'
  );
}

/** Call it once the moved documents and their data are in place. */
export function recordDocumentMoves(moves: DocumentMove[]): void {
  if (moves.length === 0) return;
  for (const move of moves) known.set(move.id, move);
  const movedIds = new Set(moves.map((m) => m.id));
  const all = [...readStored().filter((m) => !movedIds.has(m.id)), ...moves];
  writeScopeRaw(movesScopeOf(getWorkspaceScope()), WORKSPACE_KEYS.documentMoves, JSON.stringify(all));
  for (const listener of [...listeners]) {
    try {
      listener(moves);
    } catch {
      // The import itself went well
    }
  }
}

/** Where the document with this old id is now, or null when it never moved. */
export function findDocumentMove(id: string): DocumentMove | null {
  let found: DocumentMove | null = null;
  const seen = new Set([id]);
  for (;;) {
    const at: string = found?.to ?? id;
    const next: DocumentMove | undefined =
      known.get(at) ?? readStored().find((m) => m.id === at);
    if (!next || seen.has(next.to)) return found;
    seen.add(next.to);
    found = { id, to: next.to, updatedAt: next.updatedAt ?? null };
  }
}

const POLL_MS = 250;

/** For a document another tab is sending right now: resolves as soon as that tab has written it down. */
export async function waitForDocumentMove(id: string, limitMs = 8000): Promise<DocumentMove | null> {
  for (let waited = 0; waited < limitMs; waited += POLL_MS) {
    const move = findDocumentMove(id);
    if (move) return move;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  return findDocumentMove(id);
}

export function resolveMigratedDocumentId(id: string): string {
  return findDocumentMove(id)?.to ?? id;
}

export function subscribeDocumentMoves(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
