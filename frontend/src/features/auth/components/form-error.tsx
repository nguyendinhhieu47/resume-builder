'use client';

import { CircleAlert, TriangleAlert } from 'lucide-react';

import styles from './auth-form.module.css';

/** What the server said, announced as soon as it appears. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className={styles.formError} role="alert">
      <CircleAlert aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

/** Why a press did not send the form yet. */
export function FormNotice({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className={styles.formNotice} role="alert" data-status="warning">
      <TriangleAlert aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}
