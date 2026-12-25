'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';

import { NativeButton } from '../native-button';
import styles from './footer.module.css';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type FormState = 'idle' | 'invalid' | 'sending' | 'done' | 'failed';

export interface SignupFormProps {
  /** Rejects, or resolves to false, when the address was not taken. */
  onSubscribe: (email: string) => Promise<void | boolean>;
}

export function SignupForm({ onSubscribe }: SignupFormProps) {
  const t = useTranslations('common.footer');
  const [state, setState] = useState<FormState>('idle');
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (state === 'sending') return;
    const email = inputRef.current?.value.trim() ?? '';
    if (!EMAIL.test(email)) {
      setState('invalid');
      inputRef.current?.focus();
      return;
    }
    setState('sending');
    const isTaken = await onSubscribe(email).then((result) => result !== false, () => false);
    setState(isTaken ? 'done' : 'failed');
  };

  if (state === 'done') {
    return (
      <p className={styles.signup} role="status">
        {t('subscribedMessage')}
      </p>
    );
  }

  const message = { invalid: t('invalidEmailMessage'), failed: t('failedMessage'), idle: '', sending: '' }[state];

  return (
    <form className={styles.signup} onSubmit={submit} noValidate>
      <label htmlFor={id}>{t('signupLabel')}</label>
      <div className={styles.signupRow}>
        <input
          ref={inputRef}
          id={id}
          className={styles.email}
          type="email"
          autoComplete="email"
          placeholder={t('placeholder')}
          aria-invalid={state === 'invalid' || undefined}
          aria-describedby={`${id}-message`}
          // What is being sent stays as it is, and typing does not free the button.
          readOnly={state === 'sending'}
          onChange={() => setState('idle')}
        />
        <NativeButton type="submit" isLoading={state === 'sending'}>
          {t('subscribeAria')}
        </NativeButton>
      </div>
      <p id={`${id}-message`} className={styles.message} aria-live="polite">
        {message}
      </p>
    </form>
  );
}
