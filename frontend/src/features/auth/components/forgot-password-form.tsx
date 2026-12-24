/**
 * @file forgot-password-form.tsx
 * @description Sets a new password with a 6-digit code: first the address, then the code and the
 * password together. Never says whether the address has an account, because the server does not.
 */

'use client';

import { useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { CodeField } from '@/components/code-field';
import { TextField } from '@/components/text-field';
import { accountErrorMessage, type AccountErrorMessage } from '@/lib/auth/account-errors';
import { broadcastAuthEvent } from '@/lib/auth/client-session';
import { clearAllWorkspaceClientData } from '@/lib/workspace-store';

import { forgotPasswordAction, resetPasswordAction } from '../actions/account.action';
import { useOneAtATime } from '../hooks/use-one-at-a-time';
import { useResendTimer } from '../hooks/use-resend-timer';
import { forgetResetProgress, useResetProgress, writeResetProgress } from '../hooks/use-reset-progress';
import { validateForgot, validateReset, type AuthFieldErrors } from '../lib/auth-form';
import { codeSent, EMPTY_PROGRESS } from '../lib/reset-progress';
import { RESEND_WAIT_SECONDS } from '../lib/resend-wait';
import { FormError, FormSuccess } from './form-error';
import { PasswordField } from './password-field';
import { ResendCode } from './resend-code';

import styles from './auth-form.module.css';

const RESET_DONE_PATH = '/login?reset=1';

const subscribeNothing = () => () => {};
const bold = (chunks: ReactNode) => <b>{chunks}</b>;

export function ForgotPasswordForm() {
  const { email, sentAt } = useResetProgress();
  // Set by moving on, not by a reload, which must not pull focus (and a phone's keyboard) up.
  const [hasMoved, setHasMoved] = useState(false);

  if (sentAt !== null) {
    return <ResetStep key={email} email={email} sentAt={sentAt} isNew={hasMoved} onLeave={() => setHasMoved(true)} />;
  }
  // Keyed: the stored address is known only after hydration.
  return <EmailStep key={`email:${email}`} initialEmail={email} isBack={hasMoved} onSent={() => setHasMoved(true)} />;
}

interface EmailStepProps {
  initialEmail: string;
  isBack: boolean;
  onSent: () => void;
}

function EmailStep({ initialEmail, isBack, onSent }: EmailStepProps) {
  const t = useTranslations('workspace.auth');
  // Before hydration a press would submit the form natively.
  const isReady = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const [email, setEmail] = useState(initialEmail);
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [formError, setFormError] = useState<AccountErrorMessage | null>(null);
  const { pending, run } = useOneAtATime<'send'>();
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  const send = async () => {
    const address = email.trim();
    const found = validateForgot({ email: address });
    setErrors(found);
    setFormError(null);
    if (found.email) {
      inputRef.current?.focus();
      return;
    }
    const result = await run('send', () => forgotPasswordAction(address));
    if (!result) return;
    if (result.ok) {
      onSent();
      writeResetProgress(codeSent(address, Date.now()));
    } else if (result.code === 'VALIDATION_ERROR') {
      setErrors({ email: 'emailInvalid' });
      inputRef.current?.focus();
    } else {
      setFormError(accountErrorMessage(result.code, result.meta));
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void send();
  };

  return (
    <form className={styles.form} method="post" onSubmit={onSubmit} noValidate>
      <p className={styles.text}>{t('forgotLead')}</p>
      <TextField
        inputRef={inputRef}
        autoFocus={isBack}
        name="email"
        label={t('emailLabel')}
        type="email"
        autoComplete="email"
        placeholder={t('emailPlaceholder')}
        value={email}
        onChange={(value) => {
          setEmail(value);
          setErrors({});
        }}
        errorMessage={errors.email && t(errors.email)}
        isReadOnly={pending !== null}
        isRequired
      />
      <FormError message={formError && t(formError.key, formError.values)} />
      <Button
        type="submit"
        size="l"
        className={styles.submit}
        isDisabled={!isReady}
        isLoading={pending !== null}
      >
        {pending ? t('sendingCode') : t('sendCode')}
      </Button>
    </form>
  );
}

interface ResetStepProps {
  email: string;
  sentAt: number;
  /** The person has just come from the first step. */
  isNew: boolean;
  onLeave: () => void;
}

function ResetStep({ email, sentAt, isNew, onLeave }: ResetStepProps) {
  const t = useTranslations('workspace.auth');
  const router = useRouter();
  const { secondsLeft } = useResendTimer(new Date(sentAt + RESEND_WAIT_SECONDS * 1000).toISOString());
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [isCodeRefused, setCodeRefused] = useState(false);
  const [formError, setFormError] = useState<AccountErrorMessage | null>(null);
  const [isResent, setResent] = useState(false);
  // Stays set while the browser moves on to the sign-in page.
  const [isDone, setDone] = useState(false);
  const { pending, run } = useOneAtATime<'reset' | 'resend'>();
  const codeRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const isBusy = pending !== null || isDone;

  const clearMessages = () => {
    setErrors({});
    setCodeRefused(false);
    setFormError(null);
    setResent(false);
  };

  const reset = async () => {
    if (isBusy) return;
    clearMessages();
    const found = validateReset({ code, password });
    setErrors(found);
    if (found.code || found.password) {
      (found.code ? codeRef : passwordRef).current?.focus();
      return;
    }
    const result = await run('reset', () => resetPasswordAction({ email, code, newPassword: password }));
    if (!result) return;
    if (result.ok) {
      setDone(true);
      forgetResetProgress();
      if (result.data.signedOut) {
        clearAllWorkspaceClientData();
        broadcastAuthEvent('logout');
      }
      router.replace(RESET_DONE_PATH);
    } else if (result.code === 'RESET_CODE_INVALID') {
      setCodeRefused(true);
      // Selected, so that typing starts a new code; focus also reads the error out.
      codeRef.current?.focus();
      codeRef.current?.select();
    } else if (result.code === 'PASSWORD_TOO_LONG') {
      setErrors({ password: 'passwordTooLong' });
      passwordRef.current?.focus();
    } else {
      setFormError(accountErrorMessage(result.code, result.meta));
    }
  };

  const resend = async () => {
    if (isBusy) return;
    clearMessages();
    const result = await run('resend', () => forgotPasswordAction(email));
    if (!result) return;
    if (!result.ok) {
      setFormError(accountErrorMessage(result.code, result.meta));
      return;
    }
    setCode('');
    setResent(true);
    writeResetProgress(codeSent(email, Date.now()));
    codeRef.current?.focus();
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void reset();
  };

  const codeError = isCodeRefused ? t('resetCodeInvalid') : errors.code && t(errors.code);

  return (
    <form className={styles.form} method="post" onSubmit={onSubmit} noValidate>
      <p className={styles.text}>{t.rich('forgotSent', { email, b: bold })}</p>
      <input
        className={styles.username}
        type="email"
        name="email"
        autoComplete="username"
        value={email}
        readOnly
        tabIndex={-1}
        aria-hidden="true"
      />
      <CodeField
        inputRef={codeRef}
        autoFocus={isNew}
        label={t('codeLabel')}
        name="code"
        value={code}
        onChange={(value) => {
          setCode(value);
          setCodeRefused(false);
          setErrors((current) => ({ ...current, code: undefined }));
        }}
        // The password is still to come, so a whole code moves on instead of submitting.
        onComplete={() => {
          if (!password) passwordRef.current?.focus();
        }}
        description={t('spamHint')}
        errorMessage={codeError}
        isReadOnly={isBusy}
        isRequired
      />
      <ResendCode secondsLeft={secondsLeft} onResend={() => void resend()} isSending={pending === 'resend'} />
      <FormSuccess message={isResent ? t('forgotSentAgain') : null} />
      <PasswordField
        inputRef={passwordRef}
        name="newPassword"
        label={t('newPasswordLabel')}
        autoComplete="new-password"
        revealLabel={t('showNewPassword')}
        supportingText={t('passwordHint')}
        value={password}
        onChange={(value) => {
          setPassword(value);
          setErrors((current) => ({ ...current, password: undefined }));
        }}
        errorMessage={errors.password && t(errors.password)}
        isReadOnly={isBusy}
        isRequired
      />
      <FormError message={formError && t(formError.key, formError.values)} />
      <Button type="submit" size="l" className={styles.submit} isLoading={pending === 'reset' || isDone}>
        {pending === 'reset' || isDone ? t('resetting') : t('resetSubmit')}
      </Button>
      <div className={styles.links}>
        <Button
          variant="text"
          isDisabled={isBusy}
          onPress={() => {
            onLeave();
            writeResetProgress(EMPTY_PROGRESS);
          }}
        >
          {t('otherEmail')}
        </Button>
      </div>
    </form>
  );
}
