/** A timeout that can be paused and resumed with the time that was left. It starts paused. */
export function createCountdown(durationMs: number, onDone: () => void) {
  let left = durationMs;
  let startedAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isStopped = false;

  const remaining = () =>
    timer === undefined ? left : Math.max(0, left - (Date.now() - startedAt));

  const pause = () => {
    left = remaining();
    clearTimeout(timer);
    timer = undefined;
  };

  return {
    remaining,
    pause,
    resume(): void {
      if (isStopped || timer !== undefined) return;
      startedAt = Date.now();
      timer = setTimeout(() => {
        isStopped = true;
        onDone();
      }, left);
    },
    /** For good: a later resume does nothing. */
    stop(): void {
      pause();
      isStopped = true;
    },
  };
}
