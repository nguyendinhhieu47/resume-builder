/**
 * @file delta-buffer.ts
 * @description Coalesces streamed text deltas so state updates happen at most once per frame.
 */

export interface DeltaBuffer {
  push(delta: string): void;
  flushNow(): void;
}

function defaultSchedule(cb: () => void): void {
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => cb());
  } else {
    setTimeout(cb, 16);
  }
}

export function createDeltaBuffer(
  flush: (text: string) => void,
  schedule: (cb: () => void) => void = defaultSchedule
): DeltaBuffer {
  let pending = '';
  let scheduled = false;

  const drain = () => {
    if (pending === '') return;
    const text = pending;
    pending = '';
    flush(text);
  };

  return {
    push(delta: string) {
      if (!delta) return;
      pending += delta;
      if (scheduled) return;
      scheduled = true;
      schedule(() => {
        scheduled = false;
        drain();
      });
    },
    flushNow() {
      drain();
    },
  };
}
