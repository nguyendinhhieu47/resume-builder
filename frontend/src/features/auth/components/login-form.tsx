/**
 * @file login-form.tsx
 * @description Sign-in form, with the choice to keep a guest's work in the account.
 */

'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { LinkButton } from '@/components/link-button';
import { TextField } from '@/components/text-field';
import { forgotPasswordPath } from '@/lib/redirect';

import { loginAction } from '../actions/auth.action';
import { carryResetEmail } from '../hooks/use-reset-progress';
import { validateLogin } from '../lib/auth-form';
import { FormError, FormNotice, FormSuccess } from './form-error';
import { GuestWorkChoice } from './guest-work-choice';
import { PasswordField } from './password-field';
import { useAuthForm } from './use-auth-form';
import { useGuestMerge } from './use-guest-merge';

import styles from './auth-form.module.css';

export interface LoginFormProps {
  onSuccess?: () => void;
  redirectTo?: string;
  /** The person has just set a new password. */
  isPasswordReset?: boolean;
}

export function LoginForm({
  onSuccess,
  redirectTo = '/dashboard',
  isPasswordReset = false,
}: LoginFormProps) {
  const t = useTranslations('common.auth');
  const tAuth = useTranslations('workspace.auth');
  const [rememberMe, setRememberMe] = useState(false);
  const rememberHintId = useId();
  const merge = useGuestMerge();

  const { isReady, isPending, errors, formError, field, onSubmit } = useAuthForm({
    initial: { email: '', password: '' },
    order: ['email', 'password'],
    validate: validateLogin,
    prepare: merge.prepare,
    onAttempt: merge.dismissNotice,
    send: ({ email, password }, keep) =>
      loginAction({ email, password, mergeGuest: keep ?? false, rememberMe, redirectTo }),
    fallbackError: 'signInFailed',
    unansweredError: 'serviceUnavailable',
    onSuccess,
  });
  return (
    <form className={styles.form} method="post" onSubmit={onSubmit} noValidate>
      {isPasswordReset ? <FormSuccess message={tAuth('resetDone')} /> : null}

      <TextField
        {...field('email')}
        label={tAuth('emailLabel')}
        type="email"
        autoComplete="email"
        placeholder={tAuth('emailPlaceholder')}
        errorMessage={errors.email && tAuth(errors.email)}
      />
      <PasswordField
        {...field('password')}
        label={tAuth('passwordLabel')}
        autoComplete="current-password"
        revealLabel={tAuth('showPassword')}
        errorMessage={errors.password && tAuth(errors.password)}
      />
      <LinkButton
        href={forgotPasswordPath(redirectTo)}
        variant="text"
        className={styles.forgot}
        onClick={() => carryResetEmail(field('email').value)}
      >
        {tAuth('forgotLink')}
      </LinkButton>

      <GuestWorkChoice merge={merge} isPending={isPending} />

      <div>
        <Checkbox
          isSelected={rememberMe}
          onChange={setRememberMe}
          isReadOnly={isPending}
          aria-describedby={rememberHintId}
        >
          {t('rememberMe')}
        </Checkbox>
        <p className={styles.hint} id={rememberHintId}>
          {t('rememberMeHint')}
        </p>
      </div>

      <FormError message={formError && tAuth(formError)} />
      <FormNotice message={merge.notice && t(merge.notice, { action: tAuth('signIn') })} />

      <Button
        type="submit"
        size="l"
        className={styles.submit}
        isDisabled={!isReady}
        isLoading={isPending}
      >
        {isPending ? tAuth('signingIn') : tAuth('signIn')}
      </Button>
    </form>
  );
}
