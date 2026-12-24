'use client';

import { useEffect, useRef } from 'react';
import { CircleAlert, TriangleAlert } from 'lucide-react';

import styles from './auth-form.module.css';

/** What the server said, announced as soon as it appears. */
export function FormError({ message }: { message: string | null }) {
  const ref = useRef<HTMLParagraphElement>(null);

  // The pressed button can be gone by now ("Create the account anyway"): do not leave focus lost.
  useEffect(() => {
    if (message && document.activeElement === document.body) ref.current?.focus();
  }, [message]);

  if (!message) return null;
  return (
    <p ref={ref} className={styles.formError} role="alert" tabIndex={-1}>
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
