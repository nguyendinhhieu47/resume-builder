/**
 * @file login-form.tsx
 * @description Sign-in form, with the choice to keep a guest's work in the account.
 */

'use client';

import { useEffect, useId, useState } from 'react';
import { Info, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { TextField } from '@/components/text-field';
import { GuestSummarySchema, type GuestSummary } from '@/contracts/auth.contract';
import { apiClient } from '@/lib/api-client';

import { loginAction } from '../actions/auth.action';
import { mergeSummary, validateLogin } from '../lib/auth-form';
import { FormError } from './form-error';
import { PasswordField } from './password-field';
import { useAuthForm } from './use-auth-form';

import styles from './auth-form.module.css';

export interface LoginFormProps {
  onSuccess?: () => void;
  redirectTo?: string;
}

export function LoginForm({ onSuccess, redirectTo = '/dashboard' }: LoginFormProps) {
  const t = useTranslations('common.auth');
  const tAuth = useTranslations('workspace.auth');
  const [guestSummary, setGuestSummary] = useState<GuestSummary | null>(null);
  const [mergeGuest, setMergeGuest] = useState(true);
  const [rememberMe, setRememberMe] = useState(false);
  const mergeHintId = useId();
  const rememberHintId = useId();

  const { isGuest, isReady, isPending, errors, formError, field, onSubmit } = useAuthForm({
    initial: { email: '', password: '' },
    order: ['email', 'password'],
    validate: validateLogin,
    send: ({ email, password }, session) =>
      loginAction({
        email,
        password,
        mergeGuest: session.isGuest && mergeSummary(guestSummary) ? mergeGuest : false,
        rememberMe,
        redirectTo,
      }),
    fallbackError: 'signInFailed',
    onSuccess,
  });
  const merge = isGuest ? mergeSummary(guestSummary) : null;

  useEffect(() => {
    if (!isGuest) return;
    let active = true;
    apiClient<GuestSummary>('/auth/guest/summary', {
      schema: GuestSummarySchema,
      cache: 'no-store',
    })
      .then((data) => {
        if (active) setGuestSummary(data);
      })
      .catch(() => {
        // Ignore if offline or guest has no server session yet
      });
    return () => {
      active = false;
    };
  }, [isGuest]);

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

      {merge ? (
        <div className={styles.merge} data-status={mergeGuest ? 'info' : 'warning'}>
          <Checkbox
            className={styles.mergeCheck}
            isSelected={mergeGuest}
            onChange={setMergeGuest}
            isReadOnly={isPending}
            aria-describedby={mergeHintId}
          >
            {t(merge.key, merge.values)}
          </Checkbox>
          <p className={styles.mergeHint} id={mergeHintId}>
            {mergeGuest ? <Info aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
            <span>{mergeGuest ? t('mergeMoved') : t('mergeDiscarded')}</span>
          </p>
        </div>
      ) : null}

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
        {isPending ? tAuth('signingIn') : tAuth('signIn')}
      </Button>
    </form>
  );
}
