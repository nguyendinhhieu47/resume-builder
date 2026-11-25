/**
 * @file register-form.tsx
 * @description Clean, minimalist Client Component for user registration.
 */

'use client';

import React, { useState, useTransition } from 'react';

import { registerAction } from '../actions/auth.action';

import styles from './login-form.module.css';

/**
 * Properties for RegisterForm component.
 */
export interface RegisterFormProps {
  /** Optional callback triggered on successful registration */
  onSuccess?: () => void;
  /** Optional redirect URL after registration */
  redirectTo?: string;
}

/**
 * RegisterForm provides the clean interactive UI for creating an account.
 *
 * @param props - RegisterFormProps
 * @returns React Client Component
 */
export function RegisterForm({ onSuccess, redirectTo = '/dashboard' }: RegisterFormProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match');
      return;
    }

    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters');
      return;
    }

    startTransition(async () => {
      const result = await registerAction({ name, email, password, redirectTo });
      if (!result.success) {
        setErrorMessage(result.error ?? 'Registration failed');
      } else {
        onSuccess?.();
      }
    });
  };

  const isFormValid =
    name.trim().length >= 2 &&
    email.trim().length > 0 &&
    password.length >= 8 &&
    confirmPassword.length >= 8;

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={styles.fieldGroup}>
        <label htmlFor="register-name" className={styles.label}>
          Full Name
        </label>
        <input
          id="register-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={styles.input}
          placeholder="John Doe"
          required
          autoComplete="name"
          disabled={isPending}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label htmlFor="register-email" className={styles.label}>
          Email
        </label>
        <input
          id="register-email"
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
        <label htmlFor="register-password" className={styles.label}>
          Password
        </label>
        <input
          id="register-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={styles.input}
          placeholder="•••••••• (min 8 characters)"
          required
          autoComplete="new-password"
          disabled={isPending}
        />
      </div>

      <div className={styles.fieldGroup}>
        <label htmlFor="register-confirm-password" className={styles.label}>
          Confirm Password
        </label>
        <input
          id="register-confirm-password"
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className={styles.input}
          placeholder="••••••••"
          required
          autoComplete="new-password"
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
        disabled={isPending || !isFormValid}
      >
        {isPending ? 'Creating Account...' : 'Create Account'}
      </button>
    </form>
  );
}
