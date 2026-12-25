/**
 * @file register-form.tsx
 * @description Sign-up form, with the choice to keep a guest's work in the account.
 */

'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { TextField } from '@/components/text-field';
import { forgotPasswordPath } from '@/lib/redirect';

import { registerAction } from '../actions/auth.action';
import { carryResetEmail } from '../hooks/use-reset-progress';
import { validateRegister } from '../lib/auth-form';
import { FormError, FormNotice } from './form-error';
import { GuestWorkChoice } from './guest-work-choice';
import { PasswordField } from './password-field';
import { useAuthForm } from './use-auth-form';
import { useGuestMerge } from './use-guest-merge';

import styles from './auth-form.module.css';

export interface RegisterFormProps {
  onSuccess?: () => void;
  redirectTo?: string;
}

export function RegisterForm({ onSuccess, redirectTo = '/dashboard' }: RegisterFormProps) {
  const t = useTranslations('common.auth');
  const tAuth = useTranslations('workspace.auth');
  const [rememberMe, setRememberMe] = useState(false);
  const rememberHintId = useId();
  const merge = useGuestMerge();

  const { isReady, isPending, errors, formError, field, onSubmit } = useAuthForm({
    initial: { name: '', email: '', password: '', confirmPassword: '' },
    order: ['name', 'email', 'password', 'confirmPassword'],
    validate: validateRegister,
    prepare: merge.prepare,
    onAttempt: merge.dismissNotice,
    send: ({ name, email, password }, keep) =>
      registerAction({ name, email, password, dropGuest: keep === false, rememberMe, redirectTo }),
    fallbackError: 'registrationFailed',
    unansweredError: 'registrationUnanswered',
    onSuccess,
  });

  return (
    <form className={styles.form} method="post" onSubmit={onSubmit} noValidate>
      <TextField
        {...field('name')}
        label={tAuth('fullNameLabel')}
        autoComplete="name"
        placeholder={tAuth('fullNamePlaceholder')}
        errorMessage={errors.name && tAuth(errors.name)}
      />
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
        autoComplete="new-password"
        revealLabel={tAuth('showPassword')}
        supportingText={tAuth('passwordHint')}
        errorMessage={errors.password && tAuth(errors.password)}
      />
      <PasswordField
        {...field('confirmPassword')}
        label={tAuth('confirmPasswordLabel')}
        autoComplete="new-password"
        revealLabel={tAuth('showConfirmPassword')}
        errorMessage={errors.confirmPassword && tAuth(errors.confirmPassword)}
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

      <FormError
        message={formError && tAuth(formError)}
        // Also the way back to an address that someone else registered first.
        action={
          formError === 'emailTaken' ? (
            <Link href={forgotPasswordPath(redirectTo)} onClick={() => carryResetEmail(field('email').value)}>
              {tAuth('forgotLink')}
            </Link>
          ) : null
        }
      />
      <FormNotice message={merge.notice && t(merge.notice, { action: tAuth('createAccount') })} />

      <Button
        type="submit"
        size="l"
        className={styles.submit}
        isDisabled={!isReady}
        isLoading={isPending}
      >
        {isPending ? tAuth('creatingAccount') : tAuth('createAccount')}
      </Button>
    </form>
  );
}
