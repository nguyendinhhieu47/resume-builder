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
import {
  clearAllWorkspaceClientData,
  clearGuestWorkspaceClientData,
  isSharedPcMode,
  setSharedPcMode,
} from '@/lib/workspace-store';

import { workspaceAccount, type WorkspaceAccount } from './workspace-account';

type Router = ReturnType<typeof useRouter>;

export interface WorkspaceSession {
  account: WorkspaceAccount;
  isSharedPc: boolean;
  changeSharedPc(isShared: boolean): void;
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

/** Ends the server session. Offline, the caller still clears what this browser holds. */
async function endServerSession(): Promise<void> {
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
  } catch {
    // The local data is cleared either way.
  }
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

  useEffect(() => {
    if (user && !user.isAnonymous) clearGuestWorkspaceClientData();
  }, [user]);

  useEffect(
    () =>
      subscribeAuthBroadcast((kind) => {
        clearAllWorkspaceClientData();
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
      setSharedPcMode(isShared);
      reread();
    },
    async signOut() {
      await endServerSession();
      clearAllWorkspaceClientData();
      broadcastAuthEvent('logout');
      router.push('/');
      router.refresh();
    },
    async clearGuestSession() {
      await endServerSession();
      clearAllWorkspaceClientData();
      broadcastAuthEvent('guest-reset');
      openEmptyDashboard(router);
    },
  };
}
