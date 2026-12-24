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
import type { AccountErrorMessage } from '@/lib/auth/account-errors';
import { broadcastAccountChange } from '@/lib/auth/client-session';
import { runWithFreshSession } from '@/lib/auth/fresh-session';
import { useAccount } from '@/lib/auth/use-account';
import { verifyEmailPath } from '@/lib/redirect';

import { confirmEmailAction, sendVerificationAction } from '../actions/account.action';
import { useIsOnPage } from '../hooks/use-is-on-page';
import { useOneAtATime } from '../hooks/use-one-at-a-time';
import { useResendTimer } from '../hooks/use-resend-timer';
import { codeProblem } from '../lib/auth-form';
import { RESEND_WAIT_SECONDS } from '../lib/resend-wait';
import {
  afterVerifyFailure,
  clearVerifyMessages,
  confirmRefused,
  inputRefused,
  seeAccount,
  sendAnswered,
  startVerify,
  typedCode,
} from '../lib/verify-state';
import { FormError, FormSuccess } from './form-error';
import { ResendCode } from './resend-code';

import styles from './auth-form.module.css';

const CHANGE_EMAIL_PATH = '/settings/account?edit=email';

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
  return (
    <div className={styles.form}>
      <FormSuccess message={children} />
      <LinkButton href={redirectTo} size="l" className={styles.submit}>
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

  const [stored, setState] = useState(() => startVerify(account.resendAvailableAt, isSent));
  const state = seeAccount(stored, account.resendAvailableAt);
  if (state !== stored) setState(state);

  const [code, setCode] = useState('');
  const { pending, run } = useOneAtATime<'confirm' | 'send'>();
  const { isOnPage, leave } = useIsOnPage();
  const inputRef = useRef<HTMLInputElement>(null);

  // `?sent=0` spoke of the registration email. Kept, a reload would say so again after a later one.
  const { showsField } = state;
  useEffect(() => {
    if (showsField && !isSent) window.history.replaceState(null, '', verifyEmailPath(redirectTo));
  }, [showsField, isSent, redirectTo]);

  const finish = (user: AuthUser) => {
    update(user);
    broadcastAccountChange();
    snackbars.add({ text: t('emailAlreadyVerified'), closeLabel: tWorkspace('close') });
    // Whoever has gone elsewhere meanwhile stays there.
    if (isOnPage()) router.replace(redirectTo);
  };

  const follow = (failure: string) => {
    switch (afterVerifyFailure(failure)) {
      case 'finish':
        finish({ ...account, emailVerified: true });
        break;
      case 'fix-code':
        // Selected, so that typing starts a new code; focus also reads the error out.
        inputRef.current?.focus();
        inputRef.current?.select();
        break;
      case 'ask-again':
        // A session that is over ends on the sign-in page.
        void reload();
        break;
    }
  };

  const confirm = async (entered: string) => {
    setState(clearVerifyMessages);
    const problem = codeProblem(entered);
    if (problem) {
      setState((current) => inputRefused(current, problem));
      inputRef.current?.focus();
      return;
    }
    const result = await run('confirm', () =>
      runWithFreshSession(() => confirmEmailAction(normalizeCode(entered)!))
    );
    if (!result) return;
    if (result.ok) {
      finish(result.data);
      return;
    }
    setState((current) => confirmRefused(current, result));
    follow(result.code);
  };

  const send = async () => {
    setState(clearVerifyMessages);
    const result = await run('send', () => runWithFreshSession(sendVerificationAction));
    if (!result) return;
    setState((current) => sendAnswered(current, result));
    if (!result.ok && result.code !== 'CODE_COOLDOWN') {
      follow(result.code);
      return;
    }
    waitFor((result.ok ? undefined : result.meta.retryAfterSeconds) ?? RESEND_WAIT_SECONDS);
    if (result.ok) setCode('');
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
              setState(typedCode);
            }}
            onComplete={(entered) => void confirm(entered)}
            description={t('spamHint')}
            errorMessage={message(state.codeError)}
            isReadOnly={pending === 'confirm'}
            isRequired
          />
          <FormError message={message(state.formError)} />
          <FormSuccess message={state.isResent ? t('codeSentAgain') : null} />
          <Button type="submit" size="l" className={styles.submit} isLoading={pending === 'confirm'}>
            {pending === 'confirm' ? t('verifying') : t('verifySubmit')}
          </Button>
          <ResendCode secondsLeft={secondsLeft} onResend={() => void send()} isSending={pending === 'send'} />
        </>
      ) : (
        <>
          <FormError message={message(state.formError)} />
          <Button size="l" className={styles.submit} onPress={() => void send()} isLoading={pending === 'send'}>
            {pending === 'send' ? t('sendingCode') : t('sendCode')}
          </Button>
        </>
      )}
      <div className={styles.links}>
        <LinkButton href={CHANGE_EMAIL_PATH} variant="text" onClick={leave}>
          {t('changeEmail')}
        </LinkButton>
        <LinkButton href={redirectTo} variant="text" onClick={leave}>
          {t('verifyLater')}
        </LinkButton>
      </div>
    </form>
  );
}
