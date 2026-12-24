import type { StoredAction } from '@/lib/workspace/document-actions';
import type { StoredDocumentRecord } from '@/lib/workspace/types';

import { isSignedOut, type StoredChange } from './action-result.ts';

export interface ChangeSteps {
  ensureSession: () => Promise<unknown>;
  /** The id the server knows a listed document by. */
  resolveId: (listedId: string) => string;
  /** Makes the change. Resolves only when it is stored, and rejects otherwise. */
  send: (id: string, change: StoredChange) => Promise<StoredAction | void>;
  /** Reads and shows what is stored now. */
  load: () => Promise<StoredDocumentRecord[]>;
  /** Gets the ids that cannot be changed for the moment. */
  onBusyChange: (ids: ReadonlySet<string>) => void;
}

export type ChangeResult =
  /** Without `isSent` it is stored on this device only. */
  | { status: 'done'; id: string; isSent: boolean; active: StoredDocumentRecord[] }
  | { status: 'failed'; error: unknown }
  /** Another change of the same document is running. Nothing was sent. */
  | { status: 'busy' }
  | { status: 'signed-out' };

/**
 * Changes stored documents, each one once at a time, and tells what came of it.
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

    let stored: StoredAction | void;
    try {
      stored = await send(id, change);
    } catch (error) {
      if (isSignedOut(error)) throw error;
      // The refusal is the news, not a list that cannot be read after it.
      await load().catch((loadError: unknown) => {
        if (isSignedOut(loadError)) throw loadError;
      });
      return { status: 'failed', error };
    }
    const active = await load();
    // A document that was only in this browser may have been sent with the list.
    const isSentNow = (sentId: string) => {
      const listed = active.find((doc) => doc.id === resolveId(sentId));
      return resolveId(sentId) !== sentId && !listed?.localEdit;
    };
    const isSent = !stored || stored.isSent || isSentNow(stored.id);
    return { status: 'done', id: resolveId(id), isSent, active };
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
