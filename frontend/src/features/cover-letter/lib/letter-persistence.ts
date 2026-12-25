/**
 * When and how a letter is saved. Pure apart from its timer: the requests come from the caller
 * (hooks/use-cover-letter.ts).
 */

import { isTakingLong } from '../../../lib/workspace/slow-save.ts';

export type PersistStep = 'none' | 'create' | 'update';

/** What an unsaved letter needs next. While its document is being created, edits wait for the id. */
export function nextPersistStep({
  documentId,
  creating,
  dirty,
}: {
  documentId: string | undefined;
  creating: boolean;
  dirty: boolean;
}): PersistStep {
  if (!dirty || creating) return 'none';
  return documentId ? 'update' : 'create';
}

/** `local`: only this device has it so far. */
export type LetterSaveStatus = 'saving' | 'saved' | 'local' | 'error';

export interface SavedRecord {
  id: string;
  updatedAt: string;
}

export interface LetterSaverOptions<T, R extends SavedRecord> {
  /** Leave out for a letter that is not a document yet. */
  documentId?: string;
  create: (letter: T) => Promise<R>;
  /** `null` when nothing was stored. */
  update: (id: string, letter: T, options: { keepalive: boolean }) => Promise<R | null>;
  /** Whether an update failed because the document no longer exists. */
  isGone: (error: unknown) => boolean;
  /** Whether a stored letter reached this device only; it is then sent again later. */
  isLocal?: (record: R) => boolean;
  /** Whether an update was refused because the document is newer on the server. */
  isConflict?: (error: unknown) => boolean;
  /**
   * What to do about it: `resend` when the newer one was ours, `stop` when the letter was given
   * up for the server's, `fail` when that could not be found out.
   */
  onConflict?: (id: string) => Promise<'resend' | 'stop' | 'fail'>;
  onStatus: (status: LetterSaveStatus, error?: unknown) => void;
  /** `isLatest` is false when the letter was edited while this save was on its way. */
  onSaved: (record: R, info: { isLatest: boolean }) => void;
  /** The letter holds text that an earlier visit could not send. */
  wasUnreached?: boolean;
  /** How long typing must pause before an update. */
  delayMs?: number;
  /** How long a letter that is only on this device waits for the next try. */
  localRetryMs?: number;
}

/** Our own earlier saves can be newer than what we know, but not endlessly. */
const MAX_RESENDS = 3;

/**
 * Saves the newest letter, one request at a time: one document however fast someone types, and
 * never an older text over a newer one.
 */
export function createLetterSaver<T, R extends SavedRecord = SavedRecord>({
  documentId,
  create,
  update,
  isGone,
  isLocal = () => false,
  isConflict = () => false,
  onConflict = async () => 'fail',
  onStatus,
  onSaved,
  wasUnreached = false,
  delayMs = 500,
  localRetryMs = 30_000,
}: LetterSaverOptions<T, R>) {
  let id = documentId;
  let latest: { letter: T } | null = null;
  let dirty = false;
  let isBusy = false;
  let busySince = 0;
  /** Until a save succeeds the status stays what it is, instead of flickering. */
  let hasFailed = false;
  let isOnlyLocal = false;
  let isUnreached = wasUnreached;
  let resends = 0;
  let isStopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const clearTimer = () => {
    clearTimeout(timer);
    timer = undefined;
  };

  const run = async (keepalive = false): Promise<void> => {
    clearTimer();
    const step = nextPersistStep({ documentId: id, creating: isBusy && !id, dirty });
    if (step === 'none' || isBusy || isStopped || !latest) return;

    const { letter } = latest;
    dirty = false;
    isBusy = true;
    busySince = Date.now();
    if (!hasFailed && !isOnlyLocal) onStatus('saving');

    let saved: R | null;
    try {
      saved = step === 'create' || !id ? await create(letter) : await update(id, letter, { keepalive });
      if (!saved) throw new Error('The letter was not stored.');
    } catch (error) {
      dirty = true;
      const isNewer = Boolean(id) && !isStopped && isConflict(error) && resends < MAX_RESENDS;
      const next = isNewer ? await onConflict(id!) : 'fail';
      isBusy = false;
      if (isStopped) return;
      if (next === 'stop') return stop();
      if (next === 'resend') {
        resends++;
        return run();
      }
      if (id && isGone(error)) {
        // Deleted elsewhere, or known to this device only: the text becomes a new document.
        id = undefined;
        return run();
      }
      hasFailed = true;
      isUnreached = true;
      onStatus('error', error);
      return;
    }

    isBusy = false;
    id = saved.id;
    if (isStopped) return;
    hasFailed = false;
    resends = 0;
    isOnlyLocal = isLocal(saved);
    isUnreached = isOnlyLocal;
    onSaved(saved, { isLatest: !dirty });
    if (!dirty) {
      if (isOnlyLocal) timer = setTimeout(saveAgain, localRetryMs);
      onStatus(isOnlyLocal ? 'local' : 'saved');
    } else if (timer === undefined) await run();
  };

  /** Sends a letter that did not reach the server. */
  const saveAgain = (): void => {
    if (!dirty && !isOnlyLocal) return;
    dirty = true;
    hasFailed = false;
    void run();
  };

  /** For good: nothing is saved or reported any more. */
  const stop = (): void => {
    isStopped = true;
    clearTimer();
  };

  return {
    /** Call on every change, with the whole letter. */
    edit(letter: T): void {
      if (isStopped) return;
      latest = { letter };
      dirty = true;
      if (!hasFailed && !isOnlyLocal) onStatus('saving');
      clearTimer();
      // The first edit creates the document at once, so that leaving right after it is safe.
      timer = setTimeout(() => void run(), id || isBusy || hasFailed ? delayMs : 0);
    },
    /** Saves what is unsaved now. */
    flush(options: { keepalive?: boolean } = {}): void {
      void run(options.keepalive);
    },
    /** The person asked for it, so it is shown. */
    retry(): void {
      if (isOnlyLocal) dirty = true;
      isOnlyLocal = false;
      hasFailed = false;
      void run();
    },
    saveAgain,
    hasUnsaved: (): boolean => dirty || isBusy,
    /** Whether the last save did not reach the server, or this one takes too long. */
    isUnreached: (): boolean => isUnreached || (isBusy && isTakingLong(busySince)),
    stop,
  };
}

export type LetterSaver<T, R extends SavedRecord = SavedRecord> = ReturnType<typeof createLetterSaver<T, R>>;
