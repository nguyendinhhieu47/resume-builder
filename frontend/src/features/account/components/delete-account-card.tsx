'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import type { AuthUser } from '@/contracts/auth.contract';
import { useOneAtATime } from '@/features/auth';
import { apiClient, refreshClientSession } from '@/lib/api-client';
import { runWithFreshSession } from '@/lib/auth/fresh-session';
import { signOutBrowser } from '@/lib/auth/sign-out';
import { cx } from '@/lib/cx';

import { deleteAccountAction } from '../actions/account-page.action';
import { useNotice } from '../hooks/use-notice';
import { checkSession, deleteForGood, isUnsureAfter, type Deletion } from '../lib/deletion';
import { passwordRefused, type PasswordFormState } from '../lib/password-form';
import { DeleteAccountDialog } from './delete-account-dialog';
import { SettingRow } from './setting-row';

import styles from '../account.module.css';

export interface DeleteAccountCardProps {
  account: AuthUser;
  /** The account or its session is gone; the page is about to be left. */
  onDeleted: () => void;
}

export function DeleteAccountCard({ account, onDeleted }: DeleteAccountCardProps) {
  const t = useTranslations('workspace.account');
  const router = useRouter();
  const notify = useNotice();
  const [isOpen, setOpen] = useState(false);
  const { pending, run } = useOneAtATime<'delete'>();

  // A try that was not answered: the next one may find the account gone.
  const [isUnsure, setUnsure] = useState(false);

  /** Resolves to what the form shows, or null when there is nothing left to show it to. */
  const remove = async (currentPassword: string): Promise<PasswordFormState | null> => {
    const result = await run<Deletion>('delete', async () => {
      const deletion = await deleteForGood(
        () => runWithFreshSession(() => deleteAccountAction({ currentPassword })),
        () => checkSession(() => apiClient('/auth/me', { cache: 'no-store' }), refreshClientSession),
        isUnsure
      );
      if (deletion.outcome === 'deleted' || deletion.outcome === 'ended') {
        onDeleted();
        await signOutBrowser();
      }
      return { ok: true, data: deletion };
    });
    if (!result?.ok) return null;
    const deletion = result.data;
    setUnsure(isUnsureAfter(deletion, isUnsure));
    switch (deletion.outcome) {
      case 'deleted':
      case 'ended': {
        const isKnown = deletion.outcome === 'deleted';
        notify(t(isKnown ? 'accountDeleted' : 'deleteUnconfirmed'));
        // Signing in is how to find out.
        router.replace(isKnown ? '/' : '/login');
        router.refresh();
        return null;
      }
      case 'not-deleted':
        return { errors: {}, formError: { key: 'accountNotDeleted' } };
      case 'unanswered':
      case 'refused':
        return passwordRefused(deletion.refusal, { hasNew: false });
    }
  };

  return (
    <Card className={cx(styles.card, styles.deletion)}>
      <SettingRow
        id="account-delete"
        headingLevel="h2"
        icon={<Trash2 />}
        title={t('deleteTitle')}
        isDangerous
        action={
          <Button variant="outlined" className={styles.dangerOutlined} onPress={() => setOpen(true)}>
            {t('deleteOpen')}
          </Button>
        }
      >
        <p className={styles.text}>{t('deleteText')}</p>
      </SettingRow>
      {isOpen ? (
        <DeleteAccountDialog
          email={account.email ?? ''}
          isBusy={pending !== null}
          onDelete={remove}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </Card>
  );
}
