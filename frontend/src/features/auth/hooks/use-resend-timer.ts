'use client';

import { useCallback, useState, useSyncExternalStore } from 'react';

import { availableFrom, RESEND_WAIT_SECONDS, secondsLeft } from '../lib/resend-wait';

/**
 * Where the wait for a time was cut short because this browser's clock is behind: worked out again
 * after a reload, it would start anew.
 */
const STORAGE_KEY = 'ezcv_resend_from';
const shortened = new Map<string, number>();

function readShortened(availableAt: string): number | undefined {
  if (!shortened.has(availableAt)) {
    try {
      const stored = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? 'null') as {
        availableAt?: unknown;
        from?: unknown;
      } | null;
      if (stored?.availableAt === availableAt && typeof stored.from === 'number') {
        shortened.set(availableAt, stored.from);
      }
    } catch {
      // Nothing usable stored.
    }
  }
  return shortened.get(availableAt);
}

function keepShortened(availableAt: string, from: number): void {
  shortened.set(availableAt, from);
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ availableAt, from }));
  } catch {
    // Without storage the wait is remembered for as long as this page.
  }
}

function readFrom(availableAt: string | null | undefined, now: number): number {
  if (!availableAt) return 0;
  const known = readShortened(availableAt);
  if (known !== undefined) return known;
  const from = availableFrom(availableAt, now);
  if (from < Date.parse(availableAt)) keepShortened(availableAt, from);
  return from;
}

function subscribeSeconds(onTick: () => void): () => void {
  const timer = setInterval(onTick, 1000);
  return () => clearInterval(timer);
}

export interface ResendTimer {
  /** 0 when another code may be sent. */
  secondsLeft: number;
  /** Starts a wait the server asked for in a refusal (`retryAfterSeconds` of CODE_COOLDOWN). */
  waitFor: (seconds: number) => void;
}

/** Counts down to `resendAvailableAt` of `/auth/me`, or to any time as an ISO string. */
export function useResendTimer(availableAt: string | null | undefined): ResendTimer {
  // Set by a refusal, which also happens when this browser's clock is ahead of the server's.
  const [refusedUntil, setRefusedUntil] = useState(0);
  const left = useSyncExternalStore(
    subscribeSeconds,
    () => {
      const now = Date.now();
      return secondsLeft(Math.max(readFrom(availableAt, now), refusedUntil), now);
    },
    () => RESEND_WAIT_SECONDS
  );
  const waitFor = useCallback((seconds: number) => setRefusedUntil(Date.now() + seconds * 1000), []);

  return { secondsLeft: left, waitFor };
}
