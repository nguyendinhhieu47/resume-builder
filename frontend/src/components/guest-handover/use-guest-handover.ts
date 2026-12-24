'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';
import { subscribeAuthBroadcast } from '@/lib/auth/client-session';
import { settleGuestWork } from '@/lib/workspace/guest-handover';
import type { WorkOwner } from '@/lib/workspace/work-owner';

export interface GuestHandoverOptions {
  /** Whose work is open; null while nothing is. */
  owner: () => WorkOwner | null | undefined;
  /** The page is looked at again, or somebody signed in: the author may be back. */
  onReturn: () => void;
  /** The open work is kept nowhere any more; `tell` shows the usual message. */
  onDiscarded: (tell: () => void) => void;
}

/** Long enough to read twice: what is open exists nowhere else. */
const DISCARDED_MS = 20_000;

/**
 * For an editor: somebody may sign in in another tab while a guest's work is open here. Says once
 * what became of that work, when the page is looked at again or the returned function is called,
 * after a save that failed. The owner itself knows without being told, see `work-owner.ts`.
 */
export function useGuestHandover(options: GuestHandoverOptions): () => void {
  const t = useTranslations('common.workspace');
  const latest = useRef({ options, t });
  useEffect(() => {
    latest.current = { options, t };
  });

  const told = useRef<WorkOwner | null>(null);
  const tell = useCallback(() => {
    const { options: now, t: say } = latest.current;
    const owner = now.owner();
    const handover = owner?.handover();
    if (!owner || !handover || told.current === owner) return;
    told.current = owner;
    const closeLabel = say('close');
    if (handover === 'kept') snackbars.add({ text: say('guestWorkKept'), closeLabel });
    else {
      now.onDiscarded(() =>
        snackbars.add({ text: say('guestWorkDeleted'), closeLabel, timeoutMs: DISCARDED_MS }),
      );
    }
  }, []);

  useEffect(() => {
    const look = () => {
      settleGuestWork();
      tell();
      latest.current.options.onReturn();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') look();
    };
    const unsubscribe = subscribeAuthBroadcast((kind) => {
      if (kind === 'login') look();
    });
    window.addEventListener('focus', look);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubscribe();
      window.removeEventListener('focus', look);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [tell]);

  return tell;
}
