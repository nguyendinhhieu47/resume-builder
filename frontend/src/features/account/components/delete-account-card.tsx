'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import type { AuthUser } from '@/contracts/auth.contract';
import { useOneAtATime } from '@/features/auth';
import { apiClient } from '@/lib/api-client';
import type { AccountRefusal } from '@/lib/auth/account-result';
import { runWithFreshSession } from '@/lib/auth/fresh-session';
import { signOutBrowser } from '@/lib/auth/sign-out';

import { deleteAccountAction } from '../actions/account-page.action';
import { useNotice } from '../hooks/use-notice';
import { deleteForGood } from '../lib/deletion';
import { DeleteAccountDialog } from './delete-account-dialog';

import styles from '../account.module.css';

export interface DeleteAccountCardProps {
  account: AuthUser;
  /** The account is gone; the page is about to be left. */
  onDeleted: () => void;
}

export function DeleteAccountCard({ account, onDeleted }: DeleteAccountCardProps) {
  const t = useTranslations('workspace.account');
  const router = useRouter();
  const notify = useNotice();
  const [isOpen, setOpen] = useState(false);
  const { pending, run } = useOneAtATime<'delete'>();

  /** Resolves to why the account is still there, or null. */
  const remove = async (currentPassword: string): Promise<AccountRefusal | null> => {
    const result = await run('delete', async () => {
      const answer = await deleteForGood(
        () => runWithFreshSession(() => deleteAccountAction({ currentPassword })),
        () => apiClient('/auth/me', { cache: 'no-store' })
      );
      if (!answer.ok) return answer;
      onDeleted();
      await signOutBrowser();
      return { ok: true, data: null };
    });
    if (!result) return null;
    if (!result.ok) return result;
    notify(t('accountDeleted'));
    router.replace('/');
    router.refresh();
    return null;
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
