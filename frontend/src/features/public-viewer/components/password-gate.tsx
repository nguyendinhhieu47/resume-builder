'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Lock } from 'lucide-react';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';

import type { gateErrorKey } from '../lib/load-failure';
import styles from './public-viewer.module.css';

interface PasswordGateProps {
  title: string;
  errorKey?: ReturnType<typeof gateErrorKey>;
  /** Counts refused attempts, so the same error is announced again. */
  attempt: number;
  isBusy: boolean;
  onSubmit: (password: string) => void;
}

export function PasswordGate({ title, errorKey, attempt, isBusy, onSubmit }: PasswordGateProps) {
  const t = useTranslations('workspace.publicViewer');
  const [password, setPassword] = useState('');
  const [isMissing, setMissing] = useState(false);
  const [isEdited, setEdited] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // A refused attempt puts the caret back where the next one is typed.
  useEffect(() => {
    if (errorKey && !isBusy) inputRef.current?.focus();
  }, [errorKey, isBusy]);

  const error = isMissing ? t('passwordRequired') : errorKey && !isEdited ? t(errorKey) : undefined;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setMissing(!password);
    setEdited(false);
    if (password) onSubmit(password);
    else inputRef.current?.focus();
  };

  return (
    <div className={styles.message}>
      <form className={styles.card} onSubmit={handleSubmit} noValidate>
        <Lock className={styles.icon} aria-hidden="true" />
        <h1 className={styles.messageTitle}>{t('protectedTitle')}</h1>
        <p className={styles.messageText}>{t('protectedDesc', { title })}</p>
        <TextField
          label={t('passwordLabel')}
          type="password"
          autoComplete="current-password"
          autoFocus
          isRequired
          inputRef={(node) => {
            inputRef.current = node as HTMLInputElement | null;
          }}
          value={password}
          onChange={(value) => {
            setPassword(value);
            setMissing(false);
            setEdited(true);
          }}
          errorMessage={error ? <span key={attempt} role="alert">{error}</span> : undefined}
          className={styles.field}
        />
        <Button type="submit" size="l" isLoading={isBusy} className={styles.wide}>
          {t('unlock')}
        </Button>
      </form>
    </div>
  );
}
