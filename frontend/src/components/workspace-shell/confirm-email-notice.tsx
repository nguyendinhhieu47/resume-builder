'use client';

import { useSyncExternalStore } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { MailWarning, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { LinkButton } from '@/components/link-button';
import { NativeIconButton } from '@/components/native-icon-button';
import { emailState } from '@/lib/auth/email-confirmation';
import { useAccount } from '@/lib/auth/use-account';
import { verifyEmailPath } from '@/lib/redirect';

import styles from './confirm-email-notice.module.css';
import { createNoticeDismissals } from './notice-dismissals';

const dismissals = createNoticeDismissals(() => window.sessionStorage);

/**
 * Asks a person with an unconfirmed address to confirm it. The status line is there before there
 * is anything to say, so that screen readers hear it when it appears; until then it takes no room.
 */
export function ConfirmEmailNotice({ onClose }: { onClose: () => void }) {
  const t = useTranslations('common.workspace');
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const snapshot = useAccount({ isCachedEnough: true });
  const userId = snapshot.account?.id;
  const isClosed = useSyncExternalStore(
    dismissals.subscribe,
    () => Boolean(userId) && dismissals.isClosed(userId as string),
    () => false,
  );
  const isShown = emailState(snapshot) === 'unconfirmed' && !isClosed;

  return (
    <div className={isShown ? styles.notice : undefined}>
      {isShown ? <MailWarning className={styles.icon} aria-hidden="true" /> : null}
      <p role="status" className={styles.text}>
        {isShown ? t('confirmEmailNotice') : ''}
      </p>
      {isShown && userId ? (
        <div className={styles.actions}>
          <LinkButton variant="text" href={verifyEmailPath(search ? `${pathname}?${search}` : pathname)}>
            {t('confirmEmailAction')}
          </LinkButton>
          <NativeIconButton
            aria-label={t('confirmEmailDismiss')}
            onClick={() => {
              dismissals.close(userId);
              onClose();
            }}
          >
            <X aria-hidden="true" />
          </NativeIconButton>
        </div>
      ) : null}
    </div>
  );
}
