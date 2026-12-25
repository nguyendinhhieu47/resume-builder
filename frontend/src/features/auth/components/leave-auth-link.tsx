'use client';

import { useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';

import { LinkButton } from '@/components/link-button';
import { subscribeClientSession } from '@/lib/auth/client-session';
import { continueAsGuest, endedAccountId } from '@/lib/auth/ended-session';

const hasEnded = () => endedAccountId() !== null;

/**
 * The way out of the sign-in and sign-up pages. For someone whose session has just ended it is
 * the choice to go on without the account, so it says so.
 */
export function LeaveAuthLink({ className }: { className?: string }) {
  const t = useTranslations('workspace.auth');
  const isEnded = useSyncExternalStore(subscribeClientSession, hasEnded, () => false);
  return (
    <LinkButton href="/dashboard" variant="text" className={className} onClick={continueAsGuest}>
      {t(isEnded ? 'continueAsGuest' : 'backToDashboard')}
    </LinkButton>
  );
}
