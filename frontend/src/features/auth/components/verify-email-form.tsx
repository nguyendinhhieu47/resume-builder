/**
 * @file verify-email-form.tsx
 * @description Confirms the signed-in person's email with the 6-digit code sent to it.
 */

'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { CodeField } from '@/components/code-field';
import { LinkButton } from '@/components/link-button';
import { DelayedSkeletonContainer, Skeleton } from '@/components/skeleton';
import { snackbars } from '@/components/snackbar';
import type { AuthUser } from '@/contracts/auth.contract';
import { normalizeCode } from '@/lib/account-code';
import { accountErrorMessage, type AccountErrorMessage } from '@/lib/auth/account-errors';
import { SERVICE_UNAVAILABLE, type AccountResult } from '@/lib/auth/account-result';
import { broadcastAccountChange } from '@/lib/auth/client-session';
import { runWithFreshSession } from '@/lib/auth/fresh-session';
import { useAccount } from '@/lib/auth/use-account';
import { verifyEmailPath } from '@/lib/redirect';

import { confirmEmailAction, sendVerificationAction } from '../actions/account.action';
import { useOneAtATime } from '../hooks/use-one-at-a-time';
import { useResendTimer } from '../hooks/use-resend-timer';
import { codeProblem } from '../lib/auth-form';
import { RESEND_WAIT_SECONDS } from '../lib/resend-wait';
import { FormError, FormSuccess } from './form-error';
import { ResendCode } from './resend-code';

import styles from './auth-form.module.css';

const CHANGE_EMAIL_PATH = '/settings/account?edit=email';

/** Errors about the code itself; they belong to the field. */
const CODE_ERRORS = new Set(['CODE_INVALID', 'CODE_EXPIRED', 'CODE_ATTEMPTS_EXCEEDED']);

export interface VerifyEmailFormProps {
  /** Where the person was heading; both "Later" and success go there. */
  redirectTo: string;
  /** False when the email from registration did not go out. */
  isSent: boolean;
}

export function VerifyEmailForm({ redirectTo, isSent }: VerifyEmailFormProps) {
  const t = useTranslations('workspace.auth');
  const router = useRouter();
  const { status, account, reload } = useAccount();

  useEffect(() => {
    if (status !== 'signed-out') return;
    router.replace(`/login?redirectTo=${encodeURIComponent(verifyEmailPath(redirectTo))}`);
  }, [status, router, redirectTo]);

  if (status === 'unavailable') {
    return (
      <div className={styles.form}>
        <FormError message={t('serviceUnavailable')} />
        <Button variant="tonal" onPress={() => void reload()}>
          {t('tryAgain')}
        </Button>
      </div>
    );
  }
  if (!account) {
    return (
      <DelayedSkeletonContainer className={styles.form} ariaLabel={t('loadingAccount')}>
        <Skeleton width="80%" height={20} radius={6} />
        <Skeleton height={56} radius={12} />
        <Skeleton height={56} radius={28} />
      </DelayedSkeletonContainer>
    );
  }
  if (account.emailVerified) {
    return (
      <Finished redirectTo={redirectTo}>
        {t.rich('verifyDone', { email: account.email ?? '', b: bold })}
      </Finished>
    );
  }
  if (!account.emailServiceEnabled) {
    return <Finished redirectTo={redirectTo}>{t('verifyNotNeeded')}</Finished>;
  }
  // Keyed: another account signing in from another tab starts afresh.
  return <VerifyCode key={account.id} account={account} redirectTo={redirectTo} isSent={isSent} />;
}

const bold = (chunks: ReactNode) => <b>{chunks}</b>;

/** Nothing left to do here. */
function Finished({ redirectTo, children }: { redirectTo: string; children: ReactNode }) {
  const t = useTranslations('workspace.auth');
  const linkRef = useRef<HTMLAnchorElement>(null);

  // The code form this replaced may have held the focus.
  useEffect(() => {
    if (document.activeElement === document.body) linkRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className={styles.form}>
      <FormSuccess message={children} />
      <LinkButton ref={linkRef} href={redirectTo} size="l" className={styles.submit}>
        {t('continue')}
      </LinkButton>
    </div>
  );
}

function VerifyCode({ account, redirectTo, isSent }: VerifyEmailFormProps & { account: AuthUser }) {
  const t = useTranslations('workspace.auth');
  const tWorkspace = useTranslations('common.workspace');
  const router = useRouter();
  const { reload, update } = useAccount();
  const { secondsLeft, waitFor } = useResendTimer(account.resendAvailableAt);

  // The server names a time as long as a code can still be used. Once shown, the field stays: a
  // code that dies meanwhile gets an answer, not a form that disappears.
  const isLive = Boolean(account.resendAvailableAt);
  const [showsField, setShowsField] = useState(isLive);
  if (isLive && !showsField) setShowsField(true);

  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<AccountErrorMessage | null>(null);
  const [formError, setFormError] = useState<AccountErrorMessage | null>(
    isSent || isLive ? null : accountErrorMessage('EMAIL_SEND_FAILED')
  );
  const [isResent, setResent] = useState(false);
  const { pending, run } = useOneAtATime<'confirm' | 'send'>();
  const inputRef = useRef<HTMLInputElement>(null);

  const clearMessages = () => {
    setCodeError(null);
    setFormError(null);
    setResent(false);
  };

  const finish = (user: AuthUser) => {
    update(user);
    broadcastAccountChange();
    snackbars.add({ text: t('emailAlreadyVerified'), closeLabel: tWorkspace('close') });
    router.replace(redirectTo);
  };

  const fail = (result: Extract<AccountResult<unknown>, { ok: false }>) => {
    if (result.code === 'EMAIL_ALREADY_VERIFIED') {
      // By another tab, or a second press: what the person wanted is done.
      finish({ ...account, emailVerified: true });
      return;
    }
    setFormError(accountErrorMessage(result.code, result.meta));
    // The session may be over, or a failed send has dropped the code: ask. A session that is over
    // ends on the sign-in page.
    if (result.code !== SERVICE_UNAVAILABLE) void reload();
  };

  const confirm = async (entered: string) => {
    clearMessages();
    const problem = codeProblem(entered);
    if (problem) {
      setCodeError({ key: problem });
      inputRef.current?.focus();
      return;
    }
    const result = await run('confirm', () =>
      runWithFreshSession(() => confirmEmailAction(normalizeCode(entered)!))
    );
    if (!result) return;
    if (result.ok) {
      finish(result.data);
    } else if (CODE_ERRORS.has(result.code)) {
      setCodeError(accountErrorMessage(result.code, result.meta));
      // Selected, so that typing starts a new code; focus also reads the error out.
      inputRef.current?.focus();
      inputRef.current?.select();
    } else {
      fail(result);
    }
  };

  const send = async () => {
    clearMessages();
    const isAgain = showsField;
    const result = await run('send', () => runWithFreshSession(sendVerificationAction));
    if (!result) return;
    if (!result.ok && result.code !== 'CODE_COOLDOWN') {
      // The earlier code went with the one that could not be sent.
      if (result.code === 'EMAIL_SEND_FAILED') setShowsField(false);
      fail(result);
      return;
    }
    // A refusal for the wait means that another tab has just sent one: no error, only the wait.
    waitFor((result.ok ? undefined : result.meta.retryAfterSeconds) ?? RESEND_WAIT_SECONDS);
    if (result.ok) {
      setCode('');
      setResent(isAgain);
    }
    setShowsField(true);
    await reload();
    inputRef.current?.focus();
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void confirm(code);
  };

  const message = (error: AccountErrorMessage | null) => error && t(error.key, error.values);
  const email = account.email ?? '';

  return (
    <form className={styles.form} method="post" onSubmit={onSubmit} noValidate>
      <p className={styles.text}>
        {t.rich(showsField ? 'verifySentTo' : 'verifyNoCode', { email, b: bold })}
      </p>
      {showsField ? (
        <>
          <CodeField
            inputRef={inputRef}
            label={t('codeLabel')}
            name="code"
            value={code}
            onChange={(value) => {
              setCode(value);
              setCodeError(null);
            }}
            onComplete={(entered) => void confirm(entered)}
            description={t('spamHint')}
            errorMessage={message(codeError)}
            isReadOnly={pending === 'confirm'}
            isRequired
          />
          <FormError message={message(formError)} />
          <FormSuccess message={isResent ? t('codeSentAgain') : null} />
          <Button type="submit" size="l" className={styles.submit} isLoading={pending === 'confirm'}>
            {pending === 'confirm' ? t('verifying') : t('verifySubmit')}
          </Button>
          <ResendCode secondsLeft={secondsLeft} onResend={() => void send()} isSending={pending === 'send'} />
        </>
      ) : (
        <>
          <FormError message={message(formError)} />
          <Button size="l" className={styles.submit} onPress={() => void send()} isLoading={pending === 'send'}>
            {pending === 'send' ? t('sendingCode') : t('sendCode')}
          </Button>
        </>
      )}
      <div className={styles.links}>
        <LinkButton href={CHANGE_EMAIL_PATH} variant="text">
          {t('changeEmail')}
        </LinkButton>
        <LinkButton href={redirectTo} variant="text">
          {t('verifyLater')}
        </LinkButton>
      </div>
    </form>
  );
}
