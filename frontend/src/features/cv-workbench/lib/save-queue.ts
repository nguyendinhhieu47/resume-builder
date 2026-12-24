/**
 * @file save-queue.ts
 * @description Sends saves of one document one at a time, always with the newest content, and
 * retries on its own when that can help. Free of React and timers of its own, so it is testable.
 */

import { nextRetryDelay, type SaveOutcome } from './save-outcome.ts';

export interface SaveQueueDeps<T> {
  /** The newest content. */
  read: () => T;
  hasUnsaved: () => boolean;
  /**
   * Whether the server can refuse the later one of two overlapping requests. Without a known
   * server version it takes both, and the older content could land last.
   */
  canOverlap: () => boolean;
  /** Must resolve, never reject. */
  send: (snapshot: T, opts: { keepalive: boolean }) => Promise<SaveOutcome>;
  /** `background` is true for retries nobody asked for. */
  onStart: (background: boolean) => void;
  onSettled: (snapshot: T, outcome: SaveOutcome) => void;
  setTimer: (fn: () => void, ms: number) => number;
  clearTimer: (id: number) => void;
}

export interface SaveQueue {
  /** An edit is ready to be saved. */
  request: () => void;
  /** The user asked to try again. */
  retry: () => void;
  /** The connection is back. */
  online: () => void;
  /** The page may be about to close: send now, over a running request when that is safe. */
  flush: () => void;
  /** Forget the planned retry and anything waiting (the workspace was cleared). */
  cancel: () => void;
  /** The builder is gone: send what is unsaved once, then stop. */
  dispose: () => void;
}

/** Enough for one overlapping request of our own plus one lost response. */
const MAX_RESENDS = 2;

export function createSaveQueue<T>(deps: SaveQueueDeps<T>): SaveQueue {
  let running = false;
  let waiting = false;
  let disposed = false;
  let retryable = false;
  let cancelled = false;
  let attempts = 0;
  let resends = 0;
  let timer: number | null = null;

  const clearRetry = () => {
    if (timer !== null) deps.clearTimer(timer);
    timer = null;
  };

  const start = async (opts: { background?: boolean; keepalive?: boolean } = {}) => {
    clearRetry();
    waiting = false;
    retryable = false;
    cancelled = false;
    if (!deps.hasUnsaved()) return;

    running = true;
    const snapshot = deps.read();
    deps.onStart(Boolean(opts.background));
    const outcome = await deps.send(snapshot, { keepalive: Boolean(opts.keepalive) });
    running = false;
    deps.onSettled(snapshot, outcome);
    if (cancelled) return;

    if (outcome.status === 'saved') attempts = 0;
    if (outcome.resend && resends < MAX_RESENDS) {
      resends += 1;
      void start(opts);
      return;
    }
    resends = 0;
    if (waiting && deps.read() !== snapshot) {
      void start();
      return;
    }
    waiting = false;
    if (!outcome.autoRetry || disposed) return;
    retryable = true;
    timer = deps.setTimer(() => {
      timer = null;
      attempts += 1;
      void start({ background: true });
    }, nextRetryDelay(attempts));
  };

  const request = () => {
    if (disposed) return;
    if (!running) {
      void start();
      return;
    }
    waiting = true;
    cancelled = false;
  };

  return {
    request,
    retry: () => {
      attempts = 0;
      request();
    },
    online: () => {
      attempts = 0;
      if (!disposed && !running && retryable) void start({ background: true });
    },
    flush: () => {
      if (disposed || !deps.hasUnsaved()) return;
      if (!running) {
        void start({ keepalive: true });
        return;
      }
      // The running request may die with the page. If the page lives on, the queue sends the
      // newest content after it anyway, so a refusal of this overlapping one does not matter.
      waiting = true;
      if (!deps.canOverlap()) return;
      const snapshot = deps.read();
      void deps.send(snapshot, { keepalive: true }).then((outcome) => {
        if (outcome.status === 'saved') deps.onSettled(snapshot, outcome);
      });
    },
    cancel: () => {
      clearRetry();
      waiting = false;
      retryable = false;
      cancelled = true;
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      clearRetry();
      if (running) waiting = true;
      else void start({ keepalive: true });
    },
  };
}
