'use client';

import type { ReactNode, Ref } from 'react';
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components/Button';

import { cx } from '@/lib/cx';
import type { StatusRole } from '@/lib/status-role';

import styles from './chip.module.css';

export type ChipVariant = 'assist' | 'suggestion';

export interface ChipProps
  extends Omit<AriaButtonProps, 'children' | 'className' | 'style' | 'isPending'> {
  ref?: Ref<HTMLButtonElement>;
  variant?: ChipVariant;
  icon?: ReactNode;
  status?: StatusRole;
  className?: string;
  children: ReactNode;
}

export function Chip({ variant = 'assist', icon, status, className, children, ...props }: ChipProps) {
  return (
    <AriaButton
      {...props}
      data-status={status}
      className={cx(styles.chip, styles.pressable, styles[variant], className)}
    >
      {icon ? (
        <span className={styles.icon} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span className={styles.label}>{children}</span>
    </AriaButton>
  );
}
