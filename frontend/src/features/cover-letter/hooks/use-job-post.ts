'use client';

import { useCallback, useEffect, useState } from 'react';

import { registerWorkspaceCleanupHook } from '@/lib/workspace-store';

import { createJobPostKeeper } from '../lib/letter-job-post';
import type { LetterSession } from '../lib/letter-session';

/** The job post of the open letter, remembered in this browser. For a component of its own per letter. */
export function useJobPost(current: () => LetterSession | null): [string, (text: string) => void] {
  // The letter may be closed already when the last text is written.
  const [{ session, keeper }] = useState(() => {
    const open = current();
    return { session: open, keeper: open && createJobPostKeeper(open) };
  });
  const [text, setText] = useState(keeper?.text ?? '');

  useEffect(() => {
    if (!keeper) return;
    const onVisibility = () => {
      // A phone can end the page at any time once it is hidden.
      if (document.visibilityState === 'hidden') keeper.flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', keeper.flush);
    const unregister = registerWorkspaceCleanupHook((whose) => {
      if (whose === 'everyone' || session?.owner.isGuest) keeper.end();
    });
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', keeper.flush);
      unregister();
      keeper.flush();
    };
  }, [keeper, session]);

  const change = useCallback(
    (next: string) => {
      setText(next);
      keeper?.change(next);
    },
    [keeper],
  );
  return [text, change];
}
