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
  /** Writes a waiting delete down for the next page; false when it could not. */
  hold: (id: string) => boolean;
  /** Takes the note back; false when another page has already carried the delete out. */
  release: (id: string) => boolean;
  onHiddenChange: (ids: ReadonlySet<string>) => void;
  onDeleted: (id: string) => void;
  onFailed: (id: string, error: unknown) => void;
  /** Taken back here: other tabs may be deleting it too, see `undoneElsewhere`. */
  onUndone: (id: string) => void;
}

export function createUndoableDeletes(options: UndoableDeletesOptions) {
  /** Until the item is back or really gone. */
  const hidden = new Set<string>();
  /** The snackbar of each delete that can still be undone. */
  const undoable = new Map<string, string>();
  const held = new Set<string>();
  const running = new Set<Promise<void>>();

  const setHidden = (id: string, isHidden: boolean) => {
    if (isHidden) hidden.add(id);
    else hidden.delete(id);
    options.onHiddenChange(new Set(hidden));
  };

  /** Whether the delete is still ours to undo. */
  const takeBack = (id: string) => !held.delete(id) || options.release(id);

  const giveUp = (id: string) => {
    undoable.delete(id);
    held.delete(id);
    // Also a note that another tab wrote: the next page would carry it out.
    options.release(id);
    setHidden(id, false);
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
    held.delete(id);
    const work = removeItem(id).finally(() => running.delete(work));
    running.add(work);
  };

  return {
    start(id: string, texts: { text: string; undoLabel: string; closeLabel: string }): void {
      if (hidden.has(id)) return;
      setHidden(id, true);
      const snackbar = options.snackbars.add({
        text: texts.text,
        actionLabel: texts.undoLabel,
        closeLabel: texts.closeLabel,
        onAction: () => {
          if (!takeBack(id)) return carryOut(id);
          giveUp(id);
          options.onUndone(id);
        },
        onDismiss: () => {
          if (undoable.has(id)) carryOut(id);
        },
      });
      undoable.set(id, snackbar);
    },
    /** The same item was deleted and taken back in another tab: it stays. */
    undoneElsewhere(id: string): void {
      const snackbar = undoable.get(id);
      if (!snackbar) return;
      giveUp(id);
      options.snackbars.close(snackbar);
    },
    /** The page is being left: carries out what is waiting. Resolves when every delete is done. */
    async finish(): Promise<void> {
      // Closing a snackbar starts its delete, and at once: a page that closes runs nothing later.
      for (const snackbar of [...undoable.values()]) options.snackbars.close(snackbar);
      await Promise.all(running);
    },
    pageHidden(): void {
      for (const id of undoable.keys()) if (options.hold(id)) held.add(id);
    },
    pageShown(): void {
      for (const [id, snackbar] of [...undoable]) if (!takeBack(id)) options.snackbars.close(snackbar);
    },
  };
}
