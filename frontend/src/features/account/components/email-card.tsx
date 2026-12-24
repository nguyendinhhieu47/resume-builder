'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { LinkButton } from '@/components/link-button';
import type { AuthUser } from '@/contracts/auth.contract';
import { FormError, ResendCode } from '@/features/auth';
import { cx } from '@/lib/cx';
import { verifyEmailPath } from '@/lib/redirect';

import { useAccountMessage } from '../hooks/use-account-message';
import { useEmailChange } from '../hooks/use-email-change';
import { useNotice } from '../hooks/use-notice';
import { ACCOUNT_PATH, EDIT_EMAIL_PATH } from '../lib/paths';
import { ChangeEmailDialog } from './change-email-dialog';

import styles from '../account.module.css';

const bold = (chunks: ReactNode) => <b>{chunks}</b>;

export interface EmailCardProps {
  account: AuthUser;
  isEditing: boolean;
}

export function EmailCard({ account, isEditing }: EmailCardProps) {
  const t = useTranslations('workspace.account');
  const tAuth = useTranslations('workspace.auth');
  const message = useAccountMessage();
  const notify = useNotice();
  const change = useEmailChange(account);
  const [isOpen, setOpen] = useState(isEditing);
  const mainButton = useRef<HTMLButtonElement>(null);

  // The change has been made, here or in another tab.
  const [email, setEmail] = useState(account.email);
  if (email !== account.email) {
    setEmail(account.email);
    setOpen(false);
  }

  useEffect(() => {
    if (window.location.pathname !== ACCOUNT_PATH) return;
    window.history.replaceState(null, '', isOpen ? EDIT_EMAIL_PATH : ACCOUNT_PATH);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    // Open from the start, the dialog has no button to give the focus back to.
    const button = mainButton.current;
    return () => button?.focus();
  }, [isOpen]);

  const close = () => {
    setOpen(false);
    change.leave();
  };

  const resend = async () => {
    // The countdown takes the place of the button that was pressed.
    if (await change.resend()) notify(tAuth('codeSentAgain'));
    mainButton.current?.focus();
  };

  const cancel = async () => {
    if (await change.cancel()) mainButton.current?.focus();
  };

  const { emailServiceEnabled, emailVerified, pendingEmail } = account;
  const { errors, formError } = change.state;
  // What a request answered after its dialog was closed shows here.
  const error = isOpen ? undefined : (formError ?? Object.values(errors).find(Boolean));

  return (
    <Card className={styles.card}>
      <section className={styles.section} aria-labelledby="account-email">
        <h2 id="account-email" className={styles.heading}>
          {t('emailTitle')}
        </h2>
        <div className={styles.row}>
          <p className={cx(styles.value, styles.address)}>{account.email}</p>
          {emailVerified ? (
            <p className={styles.badge} data-status="success">
              <CircleCheck aria-hidden="true" />
              {t('emailVerified')}
            </p>
          ) : emailServiceEnabled ? (
            <>
              <p className={styles.badge} data-status="warning">
                <CircleAlert aria-hidden="true" />
                {t('emailUnverified')}
              </p>
              <LinkButton href={verifyEmailPath(ACCOUNT_PATH)} variant="text">
                {t('verifyEmail')}
              </LinkButton>
            </>
          ) : null}
        </div>
        {emailServiceEnabled ? (
          <>
            {pendingEmail ? <p className={styles.text}>{t.rich('emailPending', { email: pendingEmail, b: bold })}</p> : null}
            <FormError message={message(error)} />
            <div className={styles.row}>
              {/* One button with two names, so that it keeps the focus when the dialog closes. */}
              <Button ref={mainButton} variant="tonal" onPress={() => setOpen(true)}>
                {pendingEmail ? t('enterCode') : t('changeEmail')}
              </Button>
              {pendingEmail ? (
                <Button
                  variant="text"
                  aria-label={t('cancelChangeLabel')}
                  isLoading={change.pending === 'cancel'}
                  onPress={() => void cancel()}
                >
                  {t('cancelChange')}
                </Button>
              ) : null}
            </div>
            {pendingEmail ? (
              <ResendCode
                secondsLeft={change.secondsLeft}
                onResend={() => void resend()}
                isSending={change.pending === 'resend'}
              />
            ) : null}
            {isOpen ? <ChangeEmailDialog change={change} email={account.email ?? ''} onClose={close} /> : null}
          </>
        ) : (
          <p className={styles.text}>{t('emailUnavailable')}</p>
        )}
      </section>
    </Card>
  );
}
