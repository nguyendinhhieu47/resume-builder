'use client';

import type { ReactNode, Ref } from 'react';
import { SwitchButton, SwitchField, type SwitchFieldProps } from 'react-aria-components/Switch';

import { cx } from '@/lib/cx';

import { SwitchTrack } from './switch-track';
import styles from './switch.module.css';

export interface SwitchProps extends Omit<SwitchFieldProps, 'children' | 'className' | 'style'> {
  ref?: Ref<HTMLDivElement>;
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
        <SwitchTrack />
        <span className={styles.label}>{children}</span>
      </SwitchButton>
    </SwitchField>
  );
}
