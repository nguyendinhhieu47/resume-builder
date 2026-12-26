/**
 * @file reset-link-step.tsx
 * @description The forgotten-password page opened from the button in the email: only the new
 * password is missing. Opening it changes nothing yet, so a mail scanner may.
 */

'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';

import { resetPasswordAction } from '../actions/account.action';
import { useFinishReset } from '../hooks/use-finish-reset';
import { useOneAtATime } from '../hooks/use-one-at-a-time';
import { validateNewPassword } from '../lib/auth-form';
import { inputChecked, RESET_START, resetAnswered, resetFocus, typedInto, type ResetState } from '../lib/reset-state';
import { FormError } from './form-error';
import { PasswordField } from './password-field';

import styles from './auth-form.module.css';

interface ResetLinkStepProps {
  token: string;
  redirectTo: string;
  /** The link does not work any more, and the person asks for another email. */
  onAskAgain: () => void;
}

export function ResetLinkStep({ token, redirectTo, onAskAgain }: ResetLinkStepProps) {
  const t = useTranslations('workspace.auth');
  const [password, setPassword] = useState('');
  const [state, setState] = useState(RESET_START);
  const { pending, run } = useOneAtATime<'reset'>();
  const finish = useFinishReset(redirectTo);
  const passwordRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const isBusy = pending !== null || state.isDone;

  const show = (next: ResetState) => {
    setState(next);
    if (resetFocus(next)) passwordRef.current?.focus();
  };

  const reset = async () => {
    if (isBusy) return;
    const checked = inputChecked(validateNewPassword({ password }));
    show(checked);
    if (resetFocus(checked)) return;
    const result = await run('reset', () => resetPasswordAction({ token, newPassword: password }));
    if (!result) return;
    show(resetAnswered(result));
    if (result.ok) finish(result.data);
  };

  if (state.isLinkRefused) {
    return (
      <div className={styles.form}>
        <FormError message={t('resetLinkInvalid')} />
        <Button size="l" className={styles.submit} onPress={onAskAgain}>
          {t('askForNewEmail')}
        </Button>
      </div>
    );
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void reset();
  };

  return (
    <form className={styles.form} method="post" onSubmit={onSubmit} noValidate>
      <p className={styles.text}>{t('resetLinkLead')}</p>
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
      <Button type="submit" size="l" className={styles.submit} isLoading={isBusy}>
        {isBusy ? t('resetting') : t('resetSubmit')}
      </Button>
    </form>
  );
}
