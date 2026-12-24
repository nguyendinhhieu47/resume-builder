'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { AlertDialog } from '@/components/dialog';
import { FormError, type useOneAtATime } from '@/features/auth';
import { accountErrorMessage, type AccountErrorMessage } from '@/lib/auth/account-errors';
import { runWithFreshSession } from '@/lib/auth/fresh-session';
import { useAccount } from '@/lib/auth/use-account';

import { signOutOthersAction } from '../actions/account-page.action';
import { useAccountMessage } from '../hooks/use-account-message';
import { useNotice } from '../hooks/use-notice';

import styles from '../account.module.css';

export interface SignOutOthersDialogProps {
  isBusy: boolean;
  run: ReturnType<typeof useOneAtATime<'others'>>['run'];
  onClose: () => void;
}

/** Asks first; stays open, saying why, when it does not work. */
export function SignOutOthersDialog({ isBusy, run, onClose }: SignOutOthersDialogProps) {
  const t = useTranslations('workspace.account');
  const message = useAccountMessage();
  const tWorkspace = useTranslations('common.workspace');
  const tGeneral = useTranslations('common.general');
  const { reload } = useAccount();
  const notify = useNotice();
  const [error, setError] = useState<AccountErrorMessage | null>(null);

  const confirm = async () => {
    setError(null);
    const result = await run('others', () => runWithFreshSession(signOutOthersAction));
    if (!result) return;
    if (result.ok) {
      notify(t('othersSignedOut'));
      onClose();
      return;
    }
    setError(accountErrorMessage(result.code, result.meta));
    void reload();
  };

  return (
    <AlertDialog
      isOpen
      // Once started it cannot be cancelled.
      onOpenChange={(isOpen) => {
        if (!isOpen && !isBusy) onClose();
      }}
      isCloseDisabled={isBusy}
      size="s"
      title={t('signOutOthersTitle')}
      closeLabel={tWorkspace('close')}
      actions={
        <>
          <Button variant="text" isDisabled={isBusy} onPress={onClose}>
            {tGeneral('cancel')}
          </Button>
          <Button isLoading={isBusy} onPress={() => void confirm()}>
            {tWorkspace('signOut')}
          </Button>
        </>
      }
    >
      <div className={styles.dialogFields}>
        <p>{t('signOutOthersBody')}</p>
        <FormError message={message(error)} />
      </div>
    </AlertDialog>
  );
}
