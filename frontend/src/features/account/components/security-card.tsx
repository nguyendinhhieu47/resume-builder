'use client';

import { useState } from 'react';
import { KeyRound, MonitorSmartphone } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import type { AuthUser } from '@/contracts/auth.contract';
import { useOneAtATime } from '@/features/auth';
import { cx } from '@/lib/cx';

import { ChangePasswordDialog } from './change-password-dialog';
import { EmailSetting } from './email-setting';
import { SettingRow } from './setting-row';
import { SignOutOthersDialog } from './sign-out-others-dialog';

import styles from '../account.module.css';

export interface SecurityCardProps {
  account: AuthUser;
  /** Opens with the email dialog. */
  isEditingEmail: boolean;
}

/** What a person signs in with, and where they are signed in. */
export function SecurityCard({ account, isEditingEmail }: SecurityCardProps) {
  const t = useTranslations('workspace.account');
  const [open, setOpen] = useState<'password' | 'others' | null>(null);
  // Here and not in the dialogs: one closed and opened again must not send twice.
  const { pending, run } = useOneAtATime<'password' | 'others'>();
  const close = () => setOpen(null);

  return (
    <Card className={cx(styles.card, styles.security)}>
      <section aria-labelledby="account-security">
        <h2 id="account-security" className={styles.heading}>
          {t('securityTitle')}
        </h2>
        <EmailSetting account={account} isEditing={isEditingEmail} />
        <SettingRow
          id="account-password"
          icon={<KeyRound />}
          title={t('passwordTitle')}
          action={
            <Button variant="tonal" onPress={() => setOpen('password')}>
              {t('changePassword')}
            </Button>
          }
        >
          <p className={styles.text}>{t('passwordText')}</p>
        </SettingRow>
        <SettingRow
          id="account-devices"
          icon={<MonitorSmartphone />}
          title={t('otherDevices')}
          action={
            <Button variant="tonal" onPress={() => setOpen('others')}>
              {t('signOutOthers')}
            </Button>
          }
        >
          <p className={styles.text}>{t('otherDevicesText')}</p>
        </SettingRow>
        {open === 'password' ? (
          <ChangePasswordDialog email={account.email ?? ''} isBusy={pending !== null} run={run} onClose={close} />
        ) : null}
        {open === 'others' ? <SignOutOthersDialog isBusy={pending !== null} run={run} onClose={close} /> : null}
      </section>
    </Card>
  );
}
