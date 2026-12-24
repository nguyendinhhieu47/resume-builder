/**
 * The messages waiting to be shown as snackbars. Pure, so that anything can add one without
 * loading React; the timers belong to SnackbarRegion, which pauses them on hover and focus.
 */

export interface SnackbarMessage {
  text: string;
  /** Shows an action button; `onAction` runs when it is pressed. */
  actionLabel?: string;
  onAction?: () => void;
  /** Names the close button. */
  closeLabel: string;
  timeoutMs?: number;
}

export type QueuedSnackbar = SnackbarMessage & { id: string; timeoutMs: number };

const TIMEOUT_MS = 5000;
/** An action needs time to be read, reached and pressed. */
const ACTION_TIMEOUT_MS = 10000;

export function createSnackbarQueue({ maxVisible = 1 }: { maxVisible?: number } = {}) {
  let all: QueuedSnackbar[] = [];
  let visible: readonly QueuedSnackbar[] = [];
  let count = 0;
  const listeners = new Set<() => void>();

  const update = () => {
    const next = all.slice(0, maxVisible);
    // Kept when nothing shown has changed, as useSyncExternalStore requires.
    if (next.length !== visible.length || next.some((item, i) => item !== visible[i])) visible = next;
    listeners.forEach((listener) => listener());
  };

  return {
    add(message: SnackbarMessage): string {
      const id = `snackbar-${++count}`;
      const timeoutMs = Math.max(
        message.timeoutMs ?? TIMEOUT_MS,
        message.actionLabel ? ACTION_TIMEOUT_MS : 0,
      );
      all = [...all, { ...message, id, timeoutMs }];
      update();
      return id;
    },
    close(id: string): void {
      if (!all.some((item) => item.id === id)) return;
      all = all.filter((item) => item.id !== id);
      update();
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    getSnapshot: (): readonly QueuedSnackbar[] => visible,
  };
}

/** The queue SnackbarRegion shows. */
export const snackbars = createSnackbarQueue();
