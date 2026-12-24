/**
 * Deletes that can be taken back while their snackbar is up. The item is hidden at once; the
 * delete itself runs when the snackbar goes away, or when the page is left.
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
  onHiddenChange: (ids: ReadonlySet<string>) => void;
  onDeleted: (id: string) => void;
  onFailed: (id: string, error: unknown) => void;
}

export function createUndoableDeletes(options: UndoableDeletesOptions) {
  /** Until the item is back or really gone. */
  const hidden = new Set<string>();
  /** The snackbar of each delete that can still be undone. */
  const undoable = new Map<string, string>();

  const setHidden = (id: string, isHidden: boolean) => {
    if (isHidden) hidden.add(id);
    else hidden.delete(id);
    options.onHiddenChange(new Set(hidden));
  };

  const carryOut = async (id: string) => {
    undoable.delete(id);
    try {
      await options.remove(id);
      options.onDeleted(id);
    } catch (error) {
      options.onFailed(id, error);
    }
    setHidden(id, false);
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
          undoable.delete(id);
          setHidden(id, false);
        },
        onDismiss: () => void carryOut(id),
      });
      undoable.set(id, snackbar);
    },
    /** The page is being left: carries out what is waiting. Closing the snackbars does it. */
    finish(): void {
      for (const snackbar of [...undoable.values()]) options.snackbars.close(snackbar);
    },
  };
}
