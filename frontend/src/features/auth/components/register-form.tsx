/**
 * @file register-form.tsx
 * @description Sign-up form. A guest's account is upgraded in place by the server.
 */

'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { TextField } from '@/components/text-field';

import { registerAction } from '../actions/auth.action';
import { validateRegister } from '../lib/auth-form';
import { FormError } from './form-error';
import { PasswordField } from './password-field';
import { useAuthForm } from './use-auth-form';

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

  const { isReady, isPending, errors, formError, field, onSubmit } = useAuthForm({
    initial: { name: '', email: '', password: '', confirmPassword: '' },
    order: ['name', 'email', 'password', 'confirmPassword'],
    validate: validateRegister,
    send: ({ name, email, password }) =>
      registerAction({ name, email, password, rememberMe, redirectTo }),
    fallbackError: 'registrationFailed',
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
