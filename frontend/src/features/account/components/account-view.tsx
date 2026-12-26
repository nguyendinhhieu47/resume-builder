/**
 * @file account-view.tsx
 * @description The account page of a registered person: profile, email, security, deletion.
 */

'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { LinkButton } from '@/components/link-button';
import { PageHeader } from '@/components/page-header';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import { FormError } from '@/features/auth';
import { useAccount } from '@/lib/auth/use-account';

import { ACCOUNT_PATH } from '../lib/paths';
import { DeleteAccountCard } from './delete-account-card';
import { ProfileCard } from './profile-card';
import { SecurityCard } from './security-card';

import styles from '../account.module.css';

export interface AccountViewProps {
  /** Opens with the email dialog (`?edit=email`). */
  isEditingEmail: boolean;
}

export function AccountView({ isEditingEmail }: AccountViewProps) {
  const t = useTranslations('workspace.account');
  const tAuth = useTranslations('workspace.auth');
  const { status, account, reload } = useAccount();
  // The account is gone and the browser is on its way out: no session to have "ended".
  const [isLeaving, setLeaving] = useState(false);

  let content;
  if (account) {
    content = (
      // Keyed: another account signing in from another tab starts afresh.
      <div key={account.id} className={styles.cards}>
        <ProfileCard account={account} />
        <div className={styles.column}>
          <SecurityCard account={account} isEditingEmail={isEditingEmail} />
          <DeleteAccountCard account={account} onDeleted={() => setLeaving(true)} />
        </div>
      </div>
    );
  } else if (status === 'unavailable') {
    content = (
      <div className={styles.notice}>
        <FormError message={tAuth('serviceUnavailable')} />
        <Button variant="tonal" onPress={() => void reload()}>
          {tAuth('tryAgain')}
        </Button>
      </div>
    );
  } else if (status === 'signed-out' && !isLeaving) {
    content = (
      <div className={styles.notice}>
        <FormError message={tAuth('sessionEnded')} />
        <LinkButton href={`/login?redirectTo=${encodeURIComponent(ACCOUNT_PATH)}`}>{tAuth('signIn')}</LinkButton>
      </div>
    );
  } else {
    content = (
      <DelayedSkeletonContainer className={styles.cards} ariaLabel={tAuth('loadingAccount')}>
        <Skeleton height={460} radius={28} />
        <div className={styles.column}>
          <Skeleton height={344} radius={28} />
          <Skeleton height={100} radius={28} />
        </div>
      </DelayedSkeletonContainer>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader title={t('title')} />
      {content}
    </div>
  );
}
