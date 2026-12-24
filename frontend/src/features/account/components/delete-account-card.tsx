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

import { deleteAccountAction } from '../actions/account-page.action';
import { useNotice } from '../hooks/use-notice';
import { checkSession, deleteForGood, type Deletion } from '../lib/deletion';
import { passwordRefused, type PasswordFormState } from '../lib/password-form';
import { DeleteAccountDialog } from './delete-account-dialog';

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
        setUnsure(false);
        return { errors: {}, formError: { key: 'accountNotDeleted' } };
      case 'unanswered':
        setUnsure(true);
        return passwordRefused(deletion.refusal, { hasNew: false });
      case 'refused':
        return passwordRefused(deletion.refusal, { hasNew: false });
    }
  };

  return (
    <Card className={styles.card}>
      <section className={styles.section} aria-labelledby="account-delete">
        <h2 id="account-delete" className={styles.heading}>
          {t('deleteTitle')}
        </h2>
        <div className={styles.row}>
          <p className={styles.value}>{t('deleteText')}</p>
          <Button variant="outlined" className={styles.dangerOutlined} icon={<Trash2 />} onPress={() => setOpen(true)}>
            {t('deleteOpen')}
          </Button>
        </div>
        {isOpen ? (
          <DeleteAccountDialog
            email={account.email ?? ''}
            isBusy={pending !== null}
            onDelete={remove}
            onClose={() => setOpen(false)}
          />
        ) : null}
      </section>
    </Card>
  );
}
