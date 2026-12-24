'use client';

import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { SwitchButton, SwitchField, type SwitchFieldProps } from 'react-aria-components/Switch';

import { cx } from '@/lib/cx';

import styles from './switch.module.css';

export interface SwitchProps extends Omit<SwitchFieldProps, 'children' | 'className' | 'style'> {
  className?: string;
  children: ReactNode;
}

export function Switch({
  validationBehavior = 'aria',
  className,
  children,
  ...props
}: SwitchProps) {
  return (
    <SwitchField
      {...props}
      validationBehavior={validationBehavior}
      className={cx(styles.switch, className)}
    >
      <SwitchButton className={styles.button}>
        <span className={styles.track} aria-hidden="true">
          <span className={styles.thumb}>
            <Check />
          </span>
        </span>
        <span className={styles.label}>{children}</span>
      </SwitchButton>
    </SwitchField>
  );
}
