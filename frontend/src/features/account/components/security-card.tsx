'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import type { AuthUser } from '@/contracts/auth.contract';
import { useOneAtATime } from '@/features/auth';

import { ChangePasswordDialog } from './change-password-dialog';
import { SignOutOthersDialog } from './sign-out-others-dialog';

import styles from '../account.module.css';

export function SecurityCard({ account }: { account: AuthUser }) {
  const t = useTranslations('workspace.account');
  const [open, setOpen] = useState<'password' | 'others' | null>(null);
  // Here and not in the dialogs: one closed and opened again must not send twice.
  const { pending, run } = useOneAtATime<'password' | 'others'>();
  const close = () => setOpen(null);

  return (
    <Card className={styles.card}>
      <section className={styles.section} aria-labelledby="account-security">
        <h2 id="account-security" className={styles.heading}>
          {t('securityTitle')}
        </h2>
        <div className={styles.row}>
          <p className={styles.value}>{t('passwordTitle')}</p>
          <Button variant="tonal" onPress={() => setOpen('password')}>
            {t('changePassword')}
          </Button>
        </div>
        <div className={styles.row}>
          <p className={styles.value}>{t('otherDevices')}</p>
          <Button variant="tonal" onPress={() => setOpen('others')}>
            {t('signOutOthers')}
          </Button>
        </div>
        {open === 'password' ? (
          <ChangePasswordDialog email={account.email ?? ''} isBusy={pending !== null} run={run} onClose={close} />
        ) : null}
        {open === 'others' ? <SignOutOthersDialog isBusy={pending !== null} run={run} onClose={close} /> : null}
      </section>
    </Card>
  );
}
