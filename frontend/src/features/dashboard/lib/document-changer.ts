import type { StoredDocumentRecord } from '@/lib/workspace/types';

import { isSignedOut, isStored, type StoredChange } from './action-result.ts';

export interface ChangeSteps {
  ensureSession: () => Promise<unknown>;
  /** The id the server knows a listed document by. */
  resolveId: (listedId: string) => string;
  /** Asks the repository for the change. */
  send: (id: string, change: StoredChange) => Promise<unknown>;
  /** Reads and shows what is stored now. */
  load: () => Promise<StoredDocumentRecord[]>;
  /** Gets the ids that cannot be changed for the moment. */
  onBusyChange: (ids: ReadonlySet<string>) => void;
}

export type ChangeResult =
  | { status: 'done'; id: string; active: StoredDocumentRecord[] }
  /** Without an error the repository did not complain, but the change is not stored. */
  | { status: 'failed'; error?: unknown }
  /** Another change of the same document is running. Nothing was sent. */
  | { status: 'busy' }
  | { status: 'signed-out' };

/**
 * Changes stored documents, each one once at a time, and tells what came of it. Whether a change
 * counts as done is decided here and nowhere else.
 */
export function createDocumentChanger({ ensureSession, resolveId, send, load, onBusyChange }: ChangeSteps) {
  const busy = new Set<string>();
  const report = () => onBusyChange(new Set(busy));

  const run = async (listedId: string, change: StoredChange, hold: (id: string) => void): Promise<ChangeResult> => {
    // A guest's first change gives the documents of this browser new ids on the server.
    await ensureSession();
    const id = resolveId(listedId);
    // The list shows the new id before the change is over.
    hold(id);

    let sent: unknown;
    try {
      sent = await send(id, change);
    } catch (error) {
      if (isSignedOut(error)) throw error;
      // The refusal is the news, not a list that cannot be read after it.
      await load().catch((loadError: unknown) => {
        if (isSignedOut(loadError)) throw loadError;
      });
      return { status: 'failed', error };
    }
    const active = await load();
    return isStored(change, id, active, sent)
      ? { status: 'done', id, active }
      : { status: 'failed', error: undefined };
  };

  return async (listedId: string, change: StoredChange): Promise<ChangeResult> => {
    if (busy.has(listedId)) return { status: 'busy' };
    const held = new Set<string>();
    const hold = (id: string) => {
      if (busy.has(id)) return;
      held.add(id);
      busy.add(id);
      report();
    };
    hold(listedId);
    try {
      return await run(listedId, change, hold);
    } catch (error) {
      return isSignedOut(error) ? { status: 'signed-out' } : { status: 'failed', error };
    } finally {
      held.forEach((id) => busy.delete(id));
      report();
    }
  };
}
