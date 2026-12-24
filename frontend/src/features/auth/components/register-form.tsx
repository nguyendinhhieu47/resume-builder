/**
 * @file register-form.tsx
 * @description Sign-up form. A guest's account is upgraded in place by the server.
 */

'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { TextField } from '@/components/text-field';

import { registerAction } from '../actions/auth.action';
import { carryResetEmail } from '../hooks/use-reset-progress';
import { validateRegister } from '../lib/auth-form';
import { FormError, FormNotice } from './form-error';
import { hasGuestSessionEnded, loadGuestSummary } from './guest-session';
import { PasswordField } from './password-field';
import { RegisterGuestHint } from './register-guest-hint';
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
  const [notice, setNotice] = useState<'upgradeUnsure' | 'guestEnded' | null>(null);

  // Set while we cannot tell whether the work will move; outlives the notice.
  const [isUnsure, setUnsure] = useState(false);

  // A guest's account is upgraded only with a good token, so renew it before sending.
  const prepare = async ({ isGuest, force }: { isGuest: boolean; force: boolean }) => {
    if (!isGuest || force) return true;
    const fresh = await loadGuestSummary();
    const ended = hasGuestSessionEnded();
    setUnsure(ended || fresh === 'failed');
    if (!ended && fresh !== 'failed') return true;
    setNotice(ended ? 'guestEnded' : 'upgradeUnsure');
    return null;
  };

  const { isReady, isPending, errors, formError, field, onSubmit, submit } = useAuthForm({
    initial: { name: '', email: '', password: '', confirmPassword: '' },
    order: ['name', 'email', 'password', 'confirmPassword'],
    validate: validateRegister,
    prepare,
    onAttempt: () => setNotice(null),
    send: ({ name, email, password }) =>
      registerAction({ name, email, password, rememberMe, redirectTo }),
    fallbackError: 'registrationFailed',
    unansweredError: 'registrationUnanswered',
    onSuccess,
  });

  return (
    <form className={styles.form} method="post" onSubmit={onSubmit} noValidate>
      {/* No promise while we cannot tell whether the work will move. */}
      {isUnsure ? null : <RegisterGuestHint />}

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

      <FormError
        message={formError && tAuth(formError)}
        // Also the way back to an address that someone else registered first.
        action={
          formError === 'emailTaken' ? (
            <Link href="/forgot-password" onClick={() => carryResetEmail(field('email').value)}>
              {tAuth('forgotLink')}
            </Link>
          ) : null
        }
      />
      <FormNotice message={notice && t(notice)} />

      <Button
        type="submit"
        size="l"
        className={styles.submit}
        isDisabled={!isReady}
        isLoading={isPending}
      >
        {isPending ? tAuth('creatingAccount') : tAuth('createAccount')}
      </Button>
      {notice === 'upgradeUnsure' ? (
        <Button variant="text" onPress={() => submit(true)} isDisabled={isPending}>
          {t('createAnyway')}
        </Button>
      ) : null}
    </form>
  );
}
