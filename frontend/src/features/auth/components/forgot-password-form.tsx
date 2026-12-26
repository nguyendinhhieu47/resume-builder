/**
 * @file forgot-password-form.tsx
 * @description Sets a new password: first the address, then the code of the email and the password
 * together. Opened from the button in that email it asks for the password alone. Never says whether
 * the address has an account, because the server does not.
 */

'use client';

import { useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { CodeField } from '@/components/code-field';
import { TextField } from '@/components/text-field';
import type { AccountErrorMessage } from '@/lib/auth/account-errors';

import { forgotPasswordAction, resetPasswordAction } from '../actions/account.action';
import { useFinishReset } from '../hooks/use-finish-reset';
import { useOneAtATime } from '../hooks/use-one-at-a-time';
import { useResendTimer } from '../hooks/use-resend-timer';
import { forgetResetToken, useResetToken } from '../hooks/use-reset-link';
import { useResetProgress, writeResetProgress } from '../hooks/use-reset-progress';
import { validateForgot, validateReset, type AuthFieldErrors } from '../lib/auth-form';
import { codeSent, EMPTY_PROGRESS } from '../lib/reset-progress';
import { RESEND_WAIT_SECONDS } from '../lib/resend-wait';
import {
  forgotRefused,
  inputChecked,
  RESET_START,
  resendAnswered,
  resetAnswered,
  resetFocus,
  typedInto,
  type ResetState,
} from '../lib/reset-state';
import { FormError, FormSuccess } from './form-error';
import { PasswordField } from './password-field';
import { ResendCode } from './resend-code';
import { ResetLinkStep } from './reset-link-step';

import styles from './auth-form.module.css';

const subscribeNothing = () => () => {};
const bold = (chunks: ReactNode) => <b>{chunks}</b>;

interface ForgotPasswordFormProps {
  /** Where the person was heading, once signed in with the new password. */
  redirectTo: string;
}

export function ForgotPasswordForm({ redirectTo }: ForgotPasswordFormProps) {
  const token = useResetToken();
  const { email, sentAt } = useResetProgress();
  // Set by moving on, not by a reload, which must not pull focus (and a phone's keyboard) up.
  const [hasMoved, setHasMoved] = useState(false);

  if (token !== null) {
    return (
      <ResetLinkStep
        key={token}
        token={token}
        redirectTo={redirectTo}
        onAskAgain={() => {
          setHasMoved(true);
          // To the first step, also where an earlier request had come further.
          writeResetProgress({ email, sentAt: null });
          forgetResetToken();
        }}
      />
    );
  }
  if (sentAt !== null) {
    return (
      <ResetStep
        key={email}
        email={email}
        sentAt={sentAt}
        isNew={hasMoved}
        redirectTo={redirectTo}
        onLeave={() => setHasMoved(true)}
      />
    );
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
      return;
    }
    const refused = forgotRefused(result);
    setErrors(refused.errors);
    setFormError(refused.formError);
    if (refused.errors.email) inputRef.current?.focus();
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
  redirectTo: string;
  onLeave: () => void;
}

function ResetStep({ email, sentAt, isNew, redirectTo, onLeave }: ResetStepProps) {
  const t = useTranslations('workspace.auth');
  const { secondsLeft } = useResendTimer(new Date(sentAt + RESEND_WAIT_SECONDS * 1000).toISOString());
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [state, setState] = useState(RESET_START);
  const { pending, run } = useOneAtATime<'reset' | 'resend'>();
  const finish = useFinishReset(redirectTo);
  const codeRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const isBusy = pending !== null || state.isDone;

  const show = (next: ResetState) => {
    setState(next);
    const field = resetFocus(next);
    if (field) (field === 'code' ? codeRef : passwordRef).current?.focus();
    // Selected, so that typing starts a new code; focus also reads the error out.
    if (next.isCodeRefused) codeRef.current?.select();
  };

  const reset = async () => {
    if (isBusy) return;
    const checked = inputChecked(validateReset({ code, password }));
    show(checked);
    if (resetFocus(checked)) return;
    const result = await run('reset', () => resetPasswordAction({ email, code, newPassword: password }));
    if (!result) return;
    show(resetAnswered(result));
    if (result.ok) finish(result.data);
  };

  const resend = async () => {
    if (isBusy) return;
    setState(RESET_START);
    const result = await run('resend', () => forgotPasswordAction(email));
    if (!result) return;
    show(resendAnswered(result));
    if (!result.ok) return;
    setCode('');
    writeResetProgress(codeSent(email, Date.now()));
    codeRef.current?.focus();
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void reset();
  };

  const codeError = state.isCodeRefused
    ? t('resetCodeInvalid')
    : state.errors.code && t(state.errors.code);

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
          setState((current) => typedInto(current, 'code'));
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
      <FormSuccess message={state.isResent ? t('forgotSentAgain') : null} />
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
          setState((current) => typedInto(current, 'password'));
        }}
        errorMessage={state.errors.password && t(state.errors.password)}
        isReadOnly={isBusy}
        isRequired
      />
      <FormError message={state.formError && t(state.formError.key, state.formError.values)} />
      <Button type="submit" size="l" className={styles.submit} isLoading={pending === 'reset' || state.isDone}>
        {pending === 'reset' || state.isDone ? t('resetting') : t('resetSubmit')}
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
