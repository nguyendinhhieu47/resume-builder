'use client';

import { useCallback, useState, useSyncExternalStore } from 'react';

import { createResendWaits, RESEND_WAIT_SECONDS, secondsLeft } from '../lib/resend-wait';

const waits = createResendWaits(() => window.sessionStorage);

export interface ResendTimer {
  /** 0 when another code may be sent. */
  secondsLeft: number;
  /** Starts a wait the server asked for in a refusal (`retryAfterSeconds` of CODE_COOLDOWN). */
  waitFor: (seconds: number) => void;
}

/** Counts down to a time of `/auth/me` (`resendAvailableAt`, `pendingEmailResendAvailableAt`), or any ISO string. */
export function useResendTimer(availableAt: string | null | undefined): ResendTimer {
  // Set by a refusal, which also happens when this browser's clock is ahead of the server's.
  const [refusedUntil, setRefusedUntil] = useState(0);
  const subscribe = useCallback(
    (onTick: () => void) => {
      waits.start(availableAt, Date.now());
      // The wait may have been cut short before a reload.
      onTick();
      const timer = setInterval(onTick, 1000);
      return () => clearInterval(timer);
    },
    [availableAt]
  );
  const left = useSyncExternalStore(
    subscribe,
    () => {
      const now = Date.now();
      return secondsLeft(Math.max(waits.from(availableAt, now), refusedUntil), now);
    },
    () => RESEND_WAIT_SECONDS
  );
  const waitFor = useCallback((seconds: number) => setRefusedUntil(Date.now() + seconds * 1000), []);

  return { secondsLeft: left, waitFor };
}
