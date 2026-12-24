'use client';

import type { ReactNode } from 'react';
import { FieldError } from 'react-aria-components/FieldError';
import { Text } from 'react-aria-components/Text';

import { cx } from '@/lib/cx';

import styles from './field.module.css';

export type FieldVariant = 'filled' | 'outlined';

/**
 * The line under a field: the error, or else the supporting text. React Aria links either one to
 * the control with aria-describedby.
 */
export function FieldMessages({
  supportingText,
  errorMessage,
  errorClassName,
}: {
  supportingText?: ReactNode;
  errorMessage?: ReactNode;
  /** Where a control without a field container puts its error. */
  errorClassName?: string;
}) {
  return (
    <>
      {supportingText && !errorMessage ? (
        <Text slot="description" className={styles.supporting}>
          {supportingText}
        </Text>
      ) : null}
      {/* Without a message of the caller's, this shows what React Aria reports: a `validate` or
          form error, and with validationBehavior="native" the browser's own text. */}
      <FieldError className={cx(styles.error, errorClassName)}>
        {({ validationErrors }) => errorMessage || validationErrors.join(' ')}
      </FieldError>
    </>
  );
}
