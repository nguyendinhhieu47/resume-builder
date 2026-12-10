/**
 * @file login-form.tsx
 * @description Clean, minimalist Client Component for user authentication with optional guest data merge.
 */

'use client';

import React, { useEffect, useState, useSyncExternalStore, useTransition } from 'react';
import { useTranslations } from 'next-intl';

import { InfoTooltip } from '@/components';
import { GuestSummarySchema, type GuestSummary } from '@/contracts/auth.contract';
import { apiClient } from '@/lib/api-client';
import {
  getClientSessionSnapshot,
  getServerSessionSnapshot,
  subscribeClientSession,
} from '@/lib/auth/client-session';
import { clearGuestMarker } from '@/lib/auth/ensure-session';
import { loginAction } from '../actions/auth.action';

import styles from './login-form.module.css';

export interface LoginFormProps {
  onSuccess?: () => void;
  redirectTo?: string;
}

export function LoginForm({ onSuccess, redirectTo = '/dashboard' }: LoginFormProps) {
  const t = useTranslations('common.auth');
  const tAuth = useTranslations('workspace.auth');
  const sessionUser = useSyncExternalStore(
    subscribeClientSession,
    getClientSessionSnapshot,
    getServerSessionSnapshot
  );
  const isGuest = Boolean(sessionUser?.isAnonymous);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [guestSummary, setGuestSummary] = useState<GuestSummary | null>(null);
  const [mergeGuest, setMergeGuest] = useState(true);
  const [rememberMe, setRememberMe] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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

  const hasGuestData =
    isGuest &&
    guestSummary !== null &&
    guestSummary.documentsCount + guestSummary.applicationsCount > 0;

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      if (isGuest) {
        clearGuestMarker();
      }
      const result = await loginAction({
        email,
        password,
        mergeGuest: hasGuestData ? mergeGuest : false,
        rememberMe,
        redirectTo,
      });
      if (!result.success) {
        setErrorMessage(result.error ?? tAuth('invalidCredentials'));
      } else {
        onSuccess?.();
      }
    });
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      {hasGuestData && guestSummary ? (
        <div className={styles.mergeRow}>
          <label className={styles.mergeOption}>
            <input
              type="checkbox"
              checked={mergeGuest}
              onChange={(e) => setMergeGuest(e.target.checked)}
              disabled={isPending}
            />
            <span>{t('mergeOption')}</span>
          </label>
          <InfoTooltip
            icon="info"
            title={t('mergeTitle', {
              docs: guestSummary.documentsCount,
              apps: guestSummary.applicationsCount,
            })}
            content={t('mergeHint')}
            align="right"
          />
        </div>
      ) : null}

      <div className={styles.fieldGroup}>
        <label htmlFor="login-email" className={styles.label}>
          {tAuth('emailLabel')}
        </label>
        <input
          id="login-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={styles.input}
          placeholder={tAuth('emailPlaceholder')}
          required
          autoComplete="email"
          disabled={isPending}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label htmlFor="login-password" className={styles.label}>
          {tAuth('passwordLabel')}
        </label>
        <input
          id="login-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={styles.input}
          placeholder={tAuth('passwordPlaceholder')}
          required
          autoComplete="current-password"
          disabled={isPending}
        />
      </div>

      <div className={styles.mergeRow}>
        <label className={styles.mergeOption}>
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            disabled={isPending}
          />
          <span>{t('rememberMe')}</span>
        </label>
        <InfoTooltip
          icon="info"
          title={t('rememberMe')}
          content={t('rememberMeHint')}
          align="right"
        />
      </div>

      {errorMessage ? (
        <div className={styles.errorMessage} role="alert">
          {errorMessage}
        </div>
      ) : null}

      <button
        type="submit"
        className={`${styles.submitButton} prism-rim prism-rim--pill`}
        disabled={isPending || !email || !password}
      >
        {isPending ? tAuth('signingIn') : tAuth('signIn')}
      </button>
    </form>
  );
}
