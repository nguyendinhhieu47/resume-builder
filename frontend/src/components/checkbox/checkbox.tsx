'use client';

import type { ReactNode, Ref } from 'react';
import { Check, CircleAlert, Minus } from 'lucide-react';
import {
  CheckboxButton,
  CheckboxField,
  type CheckboxFieldProps,
} from 'react-aria-components/Checkbox';

import { FieldMessages } from '@/components/field';
import { cx } from '@/lib/cx';

import styles from './checkbox.module.css';

export interface CheckboxProps
  extends Omit<CheckboxFieldProps, 'children' | 'className' | 'style'> {
  ref?: Ref<HTMLDivElement>;
  /** Makes the checkbox invalid and says why. */
  errorMessage?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Checkbox({
  errorMessage,
  isInvalid,
  validationBehavior = 'aria',
  className,
  children,
  ...props
}: CheckboxProps) {
  return (
    <CheckboxField
      {...props}
      validationBehavior={validationBehavior}
      isInvalid={errorMessage ? true : isInvalid}
      className={cx(styles.checkbox, className)}
    >
      <CheckboxButton className={styles.button}>
        {({ isIndeterminate, isInvalid }) => (
          <>
            <span className={styles.box} aria-hidden="true">
              {isIndeterminate ? <Minus /> : <Check />}
            </span>
            <span className={styles.label}>{children}</span>
            {isInvalid ? <CircleAlert className={styles.errorIcon} aria-hidden="true" /> : null}
          </>
        )}
      </CheckboxButton>
      <FieldMessages errorMessage={errorMessage} errorClassName={styles.message} />
    </CheckboxField>
  );
}
