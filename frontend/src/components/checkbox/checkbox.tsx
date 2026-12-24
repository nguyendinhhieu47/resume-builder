'use client';

import type { ReactNode } from 'react';
import { Check, CircleAlert, Minus } from 'lucide-react';
import {
  CheckboxButton,
  CheckboxField,
  type CheckboxFieldProps,
} from 'react-aria-components/Checkbox';

import { cx } from '@/lib/cx';

import styles from './checkbox.module.css';

export interface CheckboxProps
  extends Omit<CheckboxFieldProps, 'children' | 'className' | 'style'> {
  className?: string;
  children: ReactNode;
}

export function Checkbox({ className, children, ...props }: CheckboxProps) {
  return (
    <CheckboxField {...props} className={cx(styles.checkbox, className)}>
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
    </CheckboxField>
  );
}
