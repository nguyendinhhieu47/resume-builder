'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react';

import styles from './auth-form.module.css';

/** What the server said, announced as soon as it appears, with a way out under it if there is one. */
export function FormError({ message, action }: { message: ReactNode; action?: ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null);

  // The pressed button can be gone by now ("Create the account anyway"): do not leave focus lost.
  useEffect(() => {
    if (message && document.activeElement === document.body) ref.current?.focus();
  }, [message]);

  if (!message) return null;
  return (
    <p ref={ref} className={styles.formError} role="alert" tabIndex={-1}>
      <CircleAlert aria-hidden="true" />
      <span>
        {message}
        {action ? <span className={styles.formErrorAction}>{action}</span> : null}
      </span>
    </p>
  );
}

/** Good news. It keeps its live region mounted, so that a message arriving later is read out. */
export function FormSuccess({ message }: { message: ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null);

  // A live region that arrives together with its text is often not read out. Focus is, and what the
  // person pressed to get here is gone.
  useEffect(() => {
    if (document.activeElement === document.body) ref.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div role="status" className={styles.formStatus}>
      {message ? (
        <p ref={ref} className={styles.formNotice} data-status="success" tabIndex={-1}>
          <CircleCheck aria-hidden="true" />
          <span>{message}</span>
        </p>
      ) : null}
    </div>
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
