'use client';

import { CloudCheck, CloudOff, LoaderCircle, TriangleAlert } from 'lucide-react';

import styles from './save-status.module.css';

export interface SaveStatusProps {
  /** `local`: on this device only, the server is out of reach. `error`: not saved. */
  state: 'saving' | 'saved' | 'local' | 'error';
  label: string;
  /** The retry button of `local` and `error` needs both this and `onRetry`. */
  retryLabel?: string;
  onRetry?: () => void;
}

const ICONS = { saving: LoaderCircle, saved: CloudCheck, local: CloudOff, error: TriangleAlert };

/** Whether the document is saved: an icon and words, announced politely when they change. */
export function SaveStatus({ state, label, retryLabel, onRetry }: SaveStatusProps) {
  const Icon = ICONS[state];
  const canRetry = (state === 'local' || state === 'error') && onRetry && retryLabel;

  return (
    <span className={styles.root}>
      <span className={styles.status} data-state={state} aria-live="polite">
        <Icon className={styles.icon} aria-hidden="true" />
        <span className={styles.label}>{label}</span>
      </span>
      {canRetry ? (
        <button type="button" className={styles.retry} onClick={onRetry}>
          {retryLabel}
        </button>
      ) : null}
    </span>
  );
}
