/** A write to the browser's storage that waits until typing pauses. */

const PAUSE_MS = 500;

export interface LateWrite {
  /** Something has changed: writes once nothing more has for a moment. */
  schedule: () => void;
  /** Writes now what is still waiting, if anything is. */
  flush: () => void;
  /** Nothing is written any more. */
  cancel: () => void;
}

export function createLateWrite(write: () => void): LateWrite {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const flush = () => {
    if (timer === null) return;
    cancel();
    write();
  };
  return {
    schedule() {
      cancel();
      timer = setTimeout(flush, PAUSE_MS);
    },
    flush,
    cancel,
  };
}
