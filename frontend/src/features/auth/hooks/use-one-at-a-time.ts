'use client';

import { useRef, useState } from 'react';

import { unavailableResult, type AccountResult } from '@/lib/auth/account-result';

/**
 * Runs one account action at a time, however fast the presses come. `run` answers null when it did
 * nothing because one was running; a network failure is an answer like any other.
 */
export function useOneAtATime<Kind extends string>() {
  const [pending, setPending] = useState<Kind | null>(null);
  // State alone lets a second press through before the next render.
  const isBusy = useRef(false);

  const run = async <T,>(
    kind: Kind,
    action: () => Promise<AccountResult<T>>
  ): Promise<AccountResult<T> | null> => {
    if (isBusy.current) return null;
    isBusy.current = true;
    setPending(kind);
    try {
      return await action();
    } catch {
      return unavailableResult;
    } finally {
      isBusy.current = false;
      setPending(null);
    }
  };

  return { pending, run };
}
