/**
 * @file login-form.tsx
 * @description Sign-in form, with the choice to keep a guest's work in the account.
 */

'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { TextField } from '@/components/text-field';

import { loginAction } from '../actions/auth.action';
import { validateLogin } from '../lib/auth-form';
import { FormError, FormNotice } from './form-error';
import { GuestWorkChoice } from './guest-work-choice';
import { PasswordField } from './password-field';
import { useAuthForm } from './use-auth-form';
import { useGuestMerge } from './use-guest-merge';

import styles from './auth-form.module.css';

export interface LoginFormProps {
  onSuccess?: () => void;
  redirectTo?: string;
}

export function LoginForm({ onSuccess, redirectTo = '/dashboard' }: LoginFormProps) {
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
    onSuccess,
  });
  return (
    <form className={styles.form} method="post" onSubmit={onSubmit} noValidate>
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
