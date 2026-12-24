'use client';

import type { ReactNode } from 'react';
import { FieldError } from 'react-aria-components/FieldError';
import { Text } from 'react-aria-components/Text';

import styles from './field.module.css';

export type FieldVariant = 'filled' | 'outlined';

/**
 * The line under a field: the error, or else the supporting text. React Aria links either one to
 * the control with aria-describedby.
 */
export function FieldMessages({
  supportingText,
  errorMessage,
}: {
  supportingText?: ReactNode;
  errorMessage?: ReactNode;
}) {
  return (
    <>
      {supportingText && !errorMessage ? (
        <Text slot="description" className={styles.supporting}>
          {supportingText}
        </Text>
      ) : null}
      {/* Without a message of the caller's, a failed native check (required, type) shows the
          browser's own text, so that a blocked submit is never silent. */}
      <FieldError className={styles.error}>
        {({ validationErrors }) => errorMessage || validationErrors.join(' ')}
      </FieldError>
    </>
  );
}
