'use client';

import type { ReactNode, Ref } from 'react';
import { RadioButton, RadioField, type RadioFieldProps } from 'react-aria-components/RadioGroup';

import { cx } from '@/lib/cx';

import styles from './radio-group.module.css';

export interface RadioProps extends Omit<RadioFieldProps, 'children' | 'className' | 'style'> {
  ref?: Ref<HTMLDivElement>;
  className?: string;
  children: ReactNode;
}

export function Radio({ className, children, ...props }: RadioProps) {
  return (
    <RadioField {...props} className={cx(styles.radio, className)}>
      <RadioButton className={styles.button}>
        <span className={styles.circle} aria-hidden="true" />
        <span className={styles.label}>{children}</span>
      </RadioButton>
    </RadioField>
  );
}
