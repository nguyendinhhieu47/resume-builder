'use client';

import { useRouter } from 'next/navigation';

import { broadcastAuthEvent } from '@/lib/auth/client-session';
import { loginPath } from '@/lib/redirect';
import { clearWorkspaceFor } from '@/lib/workspace-store';

import type { ResetPasswordOutcome } from '../actions/account.action';
import { forgetResetProgress } from './use-reset-progress';
import { useIsOnPage } from './use-is-on-page';

/** What follows a new password: this browser is signed out, and the person signs in again. */
export function useFinishReset(redirectTo: string): (outcome: ResetPasswordOutcome) => void {
  const router = useRouter();
  const { isOnPage } = useIsOnPage();

  return ({ signedOut }) => {
    forgetResetProgress();
    if (signedOut) {
      clearWorkspaceFor('logout');
      broadcastAuthEvent('logout');
    }
    // Whoever has gone elsewhere meanwhile stays there.
    if (isOnPage()) router.replace(loginPath(redirectTo, { isReset: true }));
  };
}
