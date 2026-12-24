/**
 * @file login-form.tsx
 * @description Sign-in form, with the choice to keep a guest's work in the account.
 */

'use client';

import { useId, useState, useSyncExternalStore } from 'react';
import { Info, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { Checkbox } from '@/components/checkbox';
import { LinkButton } from '@/components/link-button';
import { TextField } from '@/components/text-field';
import {
  getClientSessionSnapshot,
  getServerSessionSnapshot,
  subscribeClientSession,
} from '@/lib/auth/client-session';

import { loginAction } from '../actions/auth.action';
import { carryResetEmail } from '../hooks/use-reset-progress';
import { validateLogin } from '../lib/auth-form';
import { FormError, FormNotice, FormSuccess } from './form-error';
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
  const mergeHintId = useId();
  const rememberHintId = useId();
  const sessionUser = useSyncExternalStore(
    subscribeClientSession,
    getClientSessionSnapshot,
    getServerSessionSnapshot
  );
  const {
    view: mergeChoice,
    isChecked,
    setChecked,
    isUnreachable,
    notice,
    dismissNotice,
    checkboxRef,
    prepare,
  } = useGuestMerge(Boolean(sessionUser?.isAnonymous));

  const { isGuest, isReady, isPending, errors, formError, field, onSubmit } = useAuthForm({
    initial: { email: '', password: '' },
    order: ['email', 'password'],
    validate: validateLogin,
    prepare,
    onAttempt: dismissNotice,
    send: ({ email, password }, mergeGuest) =>
      loginAction({ email, password, mergeGuest, rememberMe, redirectTo }),
    fallbackError: 'signInFailed',
    unansweredError: 'serviceUnavailable',
    onSuccess,
  });
  const view = isGuest ? mergeChoice : null;
  const mergeHint = !isChecked
    ? 'mergeDiscarded'
    : view?.key === 'mergeUnknown' || isUnreachable
      ? 'mergeUnknownHint'
      : 'mergeMoved';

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
        href="/forgot-password"
        variant="text"
        className={styles.forgot}
        onClick={() => carryResetEmail(field('email').value)}
      >
        {tAuth('forgotLink')}
      </LinkButton>

      {view ? (
        <div className={styles.merge} data-status={isChecked ? 'info' : 'warning'}>
          <Checkbox
            ref={checkboxRef}
            className={styles.mergeCheck}
            isSelected={isChecked}
            onChange={setChecked}
            isReadOnly={isPending}
            aria-describedby={mergeHintId}
          >
            {t(view.key, view.values)}
          </Checkbox>
          <p className={styles.mergeHint} id={mergeHintId}>
            {isChecked ? <Info aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
            <span>{t(mergeHint)}</span>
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
      <FormNotice message={notice && t(notice)} />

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
