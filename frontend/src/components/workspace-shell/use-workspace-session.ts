'use client';

import { useEffect, useReducer, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';

import {
  broadcastAuthEvent,
  getClientSessionSnapshot,
  getServerSessionSnapshot,
  subscribeAuthBroadcast,
  subscribeClientSession,
} from '@/lib/auth/client-session';
import { endSession } from '@/lib/auth/end-session';
import {
  clearWorkspaceFor,
  isSharedPcMode,
  setSharedPcMode,
} from '@/lib/workspace-store';
import { settleGuestWork } from '@/lib/workspace/guest-handover';
import { watchTabOnlyWork } from '@/lib/workspace/tab-only';

import { workspaceAccount, type WorkspaceAccount } from './workspace-account';

type Router = ReturnType<typeof useRouter>;

export interface WorkspaceSession {
  account: WorkspaceAccount;
  isSharedPc: boolean;
  /** `false` when the browser could not do it; the mode is then what it was. */
  changeSharedPc(isShared: boolean): boolean;
  signOut(): Promise<void>;
  clearGuestSession(): Promise<void>;
}

/** The documents page after a guest reset. Already there, only a reload empties its list. */
function openEmptyDashboard(router: Router): void {
  if (window.location.pathname === '/dashboard') {
    window.location.replace('/dashboard');
    return;
  }
  router.replace('/dashboard');
  router.refresh();
}

/**
 * The session of the workspace: who is here, what they can do about it, and the clean-up when it
 * changes in this tab or another. Call it once, in the shell.
 */
export function useWorkspaceSession(): WorkspaceSession {
  const router = useRouter();
  const user = useSyncExternalStore(
    subscribeClientSession,
    getClientSessionSnapshot,
    getServerSessionSnapshot,
  );
  // Clearing the session switches the mode off and announces a session change, so it is re-read then.
  const isSharedPc = useSyncExternalStore(subscribeClientSession, isSharedPcMode, () => false);
  const [, reread] = useReducer((count: number) => count + 1, 0);

  useEffect(watchTabOnlyWork, []);

  useEffect(() => {
    // Not settled yet when another tab signed in, or when there was no room before.
    settleGuestWork();
  }, [user]);

  useEffect(
    () =>
      subscribeAuthBroadcast((kind) => {
        clearWorkspaceFor(kind, { isElsewhere: true });
        if (kind === 'logout') {
          router.replace('/login');
          router.refresh();
        } else if (kind === 'guest-reset') {
          openEmptyDashboard(router);
        }
      }),
    [router],
  );

  return {
    account: workspaceAccount(user, isSharedPc),
    isSharedPc,
    changeSharedPc(isShared) {
      const isChanged = setSharedPcMode(isShared);
      reread();
      return isChanged;
    },
    async signOut() {
      await endSession();
      clearWorkspaceFor('logout');
      broadcastAuthEvent('logout');
      router.push('/');
      router.refresh();
    },
    async clearGuestSession() {
      await endSession();
      clearWorkspaceFor('guest-reset');
      broadcastAuthEvent('guest-reset');
      openEmptyDashboard(router);
    },
  };
}
