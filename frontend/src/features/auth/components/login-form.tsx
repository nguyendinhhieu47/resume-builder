/**
 * @file login-form.tsx
 * @description Clean, minimalist Client Component for user authentication.
 */

'use client';

import React, { useState, useTransition } from 'react';

import { loginAction } from '../actions/auth.action';

import styles from './login-form.module.css';

/**
 * Properties for LoginForm component.
 */
export interface LoginFormProps {
  /** Optional callback triggered on successful authentication */
  onSuccess?: () => void;
  /** Optional redirect URL after login */
  redirectTo?: string;
}

/**
 * LoginForm provides the clean interactive UI for entering credentials.
 *
 * @param props - LoginFormProps
 * @returns React Client Component
 */
export function LoginForm({ onSuccess, redirectTo = '/dashboard' }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      const result = await loginAction({ email, password, redirectTo });
      if (!result.success) {
        setErrorMessage(result.error ?? 'Invalid email or password');
      } else {
        onSuccess?.();
      }
    });
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={styles.fieldGroup}>
        <label htmlFor="login-email" className={styles.label}>
          Email
        </label>
        <input
          id="login-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={styles.input}
          placeholder="name@example.com"
          required
          autoComplete="email"
          disabled={isPending}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label htmlFor="login-password" className={styles.label}>
          Password
        </label>
        <input
          id="login-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={styles.input}
          placeholder="••••••••"
          required
          autoComplete="current-password"
          disabled={isPending}
        />
      </div>

      {errorMessage ? (
        <div className={styles.errorMessage} role="alert">
          {errorMessage}
        </div>
      ) : null}

      <button
        type="submit"
        className={styles.submitButton}
        disabled={isPending || !email || !password}
      >
        {isPending ? 'Signing in...' : 'Sign In'}
      </button>
    </form>
  );
}
