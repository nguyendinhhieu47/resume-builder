/**
 * Deletes that can be taken back while their snackbar is up. The item is hidden at once; the
 * delete itself runs when the snackbar goes away, or when the page is left. A phone may kill a
 * hidden page without a word, so while hidden the waiting ones are written down for the next page.
 */

import type { SnackbarMessage } from '@/components/snackbar';

interface Snackbars {
  add(message: SnackbarMessage): string;
  close(id: string): void;
}

export interface UndoableDeletesOptions {
  snackbars: Snackbars;
  /** The real delete. Its request must leave before it first waits for anything. */
  remove: (id: string) => Promise<void>;
  /** Writes a waiting delete down for the next page. */
  hold: (id: string) => void;
  /** Whether this browser has a copy of the item, which goes away when it is deleted. */
  isStored: (id: string) => boolean;
  /**
   * Takes the note back, whoever wrote it; false when another page is deleting the item or has
   * done so. `wasStored` is what `isStored` said when the delete began.
   */
  release: (id: string, wasStored: boolean) => boolean;
  onHiddenChange: (ids: ReadonlySet<string>) => void;
  onDeleted: (id: string) => void;
  onFailed: (id: string, error: unknown) => void;
  /** Taken back here: other tabs may be deleting it too, see `undoneElsewhere`. */
  onUndone: (id: string) => void;
  /** Undo was pressed for an item that another page has deleted. `onDeleted` follows. */
  onTooLate: (id: string) => void;
}

interface Waiting {
  snackbar: string;
  wasStored: boolean;
}

export function createUndoableDeletes(options: UndoableDeletesOptions) {
  /** Until the item is back or really gone. */
  const hidden = new Set<string>();
  /** Each delete that can still be undone. */
  const undoable = new Map<string, Waiting>();
  const running = new Set<Promise<void>>();

  const setHidden = (id: string, isHidden: boolean) => {
    if (isHidden) hidden.add(id);
    else hidden.delete(id);
    options.onHiddenChange(new Set(hidden));
  };

  const stopWaiting = (id: string) => {
    undoable.delete(id);
    setHidden(id, false);
  };

  /** Another page has seen to it: there is nothing to undo, and nothing to send. */
  const letGo = (id: string) => {
    options.onDeleted(id);
    stopWaiting(id);
  };

  const removeItem = async (id: string) => {
    try {
      await options.remove(id);
      options.onDeleted(id);
    } catch (error) {
      options.onFailed(id, error);
    }
    setHidden(id, false);
  };

  const carryOut = (id: string) => {
    undoable.delete(id);
    const work = removeItem(id).finally(() => running.delete(work));
    running.add(work);
  };

  return {
    start(id: string, texts: { text: string; undoLabel: string; closeLabel: string }): void {
      if (hidden.has(id)) return;
      const wasStored = options.isStored(id);
      setHidden(id, true);
      const snackbar = options.snackbars.add({
        text: texts.text,
        actionLabel: texts.undoLabel,
        closeLabel: texts.closeLabel,
        onAction: () => {
          if (options.release(id, wasStored)) {
            stopWaiting(id);
            options.onUndone(id);
          } else {
            options.onTooLate(id);
            letGo(id);
          }
        },
        onDismiss: () => {
          if (undoable.has(id)) carryOut(id);
        },
      });
      undoable.set(id, { snackbar, wasStored });
    },
    /** The same item was deleted and taken back in another tab: it stays. */
    undoneElsewhere(id: string): void {
      const waiting = undoable.get(id);
      if (!waiting) return;
      // A note may have been written since; the next page would carry it out.
      options.release(id, waiting.wasStored);
      stopWaiting(id);
      options.snackbars.close(waiting.snackbar);
    },
    /** The page is being left: carries out what is waiting. Resolves when every delete is done. */
    async finish(): Promise<void> {
      // Closing a snackbar starts its delete, and at once: a page that closes runs nothing later.
      for (const { snackbar } of [...undoable.values()]) options.snackbars.close(snackbar);
      await Promise.all(running);
    },
    pageHidden(): void {
      for (const id of undoable.keys()) options.hold(id);
    },
    pageShown(): void {
      for (const [id, { snackbar, wasStored }] of [...undoable]) {
        if (options.release(id, wasStored)) continue;
        letGo(id);
        options.snackbars.close(snackbar);
      }
    },
  };
}
