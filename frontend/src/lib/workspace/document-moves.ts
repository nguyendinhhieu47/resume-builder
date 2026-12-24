/**
 * @file document-moves.ts
 * @description Remembers which documents got another id when a guest's CVs were imported, and
 * tells an open editor right away. Kept with the guest data, so an old link still works after a
 * reload or in another tab.
 */

import { readScopedJson, registerWorkspaceCleanupHook, writeScopedJson } from './storage.ts';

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
const MOVES_KEY = 'document_moves_v1';

/** Also in memory: the browser storage may be full. */
const known = new Map<string, DocumentMove>();
const listeners = new Set<Listener>();
registerWorkspaceCleanupHook(() => known.clear());

function readStored(): DocumentMove[] {
  const stored = readScopedJson<unknown>(MOVES_KEY, []);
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
  writeScopedJson(MOVES_KEY, [...readStored().filter((m) => !movedIds.has(m.id)), ...moves]);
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

export function resolveMigratedDocumentId(id: string): string {
  return findDocumentMove(id)?.to ?? id;
}

export function subscribeDocumentMoves(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
