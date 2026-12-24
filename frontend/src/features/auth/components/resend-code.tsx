'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';

import styles from './auth-form.module.css';

export interface ResendCodeProps {
  /** From `useResendTimer`. */
  secondsLeft: number;
  onResend: () => void;
  isSending: boolean;
}

/** "Send the code again", or how long until that is possible. */
export function ResendCode({ secondsLeft, onResend, isSending }: ResendCodeProps) {
  const t = useTranslations('workspace.auth');
  // Set once a wait has been on screen, so that its end is worth announcing.
  const [hasWaited, setHasWaited] = useState(secondsLeft > 0);
  if (secondsLeft > 0 && !hasWaited) setHasWaited(true);

  return (
    <div className={styles.resend}>
      {secondsLeft > 0 ? (
        // Plain text that ticks; not in a live region, which would read every second.
        <p className={styles.resendWait}>{t('resendCodeIn', { seconds: secondsLeft })}</p>
      ) : (
        <Button variant="text" onPress={onResend} isLoading={isSending}>
          {isSending ? t('sendingCode') : t('resendCode')}
        </Button>
      )}
      <p className={styles.srOnly} role="status">
        {hasWaited && secondsLeft === 0 && !isSending ? t('resendReady') : ''}
      </p>
    </div>
  );
}
