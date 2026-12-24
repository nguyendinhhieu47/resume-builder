/**
 * When and how a letter is saved. Pure apart from its timer: the requests come from the caller
 * (hooks/use-cover-letter.ts).
 */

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

export type LetterSaveStatus = 'saving' | 'saved' | 'error';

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
  onStatus: (status: LetterSaveStatus, error?: unknown) => void;
  /** `isLatest` is false when the letter was edited while this save was on its way. */
  onSaved: (record: R, info: { isLatest: boolean }) => void;
  /** How long typing must pause before an update. */
  delayMs?: number;
}

/**
 * Saves the newest letter, one request at a time: one document however fast someone types, and
 * never an older text over a newer one.
 */
export function createLetterSaver<T, R extends SavedRecord = SavedRecord>({
  documentId,
  create,
  update,
  isGone,
  onStatus,
  onSaved,
  delayMs = 500,
}: LetterSaverOptions<T, R>) {
  let id = documentId;
  let latest: { letter: T } | null = null;
  let dirty = false;
  let isBusy = false;
  let hasFailed = false;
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
    // After a failure it stays "not saved" until a save succeeds, instead of flickering.
    if (!hasFailed) onStatus('saving');

    let saved: R | null;
    try {
      saved = step === 'create' || !id ? await create(letter) : await update(id, letter, { keepalive });
      if (!saved) throw new Error('The letter was not stored.');
    } catch (error) {
      isBusy = false;
      dirty = true;
      if (isStopped) return;
      if (id && isGone(error)) {
        // Deleted elsewhere, or known to this device only: the text becomes a new document.
        id = undefined;
        return run();
      }
      hasFailed = true;
      onStatus('error', error);
      return;
    }

    isBusy = false;
    id = saved.id;
    if (isStopped) return;
    hasFailed = false;
    onSaved(saved, { isLatest: !dirty });
    if (!dirty) onStatus('saved');
    else if (timer === undefined) await run();
  };

  return {
    /** Call on every change, with the whole letter. */
    edit(letter: T): void {
      if (isStopped) return;
      latest = { letter };
      dirty = true;
      if (!hasFailed) onStatus('saving');
      clearTimer();
      // The first edit creates the document at once, so that leaving right after it is safe.
      timer = setTimeout(() => void run(), id || isBusy || hasFailed ? delayMs : 0);
    },
    /** Saves what is unsaved now. */
    flush(options: { keepalive?: boolean } = {}): void {
      void run(options.keepalive);
    },
    retry(): void {
      hasFailed = false;
      void run();
    },
    /** Sends the letter once more if it was ever edited: it may have been stored on this device only. */
    saveAgain(): void {
      if (!latest) return;
      dirty = true;
      hasFailed = false;
      void run();
    },
    hasUnsaved: (): boolean => dirty || isBusy,
    /** For good: nothing is saved or reported any more. */
    stop(): void {
      isStopped = true;
      clearTimer();
    },
  };
}

export type LetterSaver<T> = ReturnType<typeof createLetterSaver<T>>;
