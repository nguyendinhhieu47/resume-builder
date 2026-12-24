'use client';

import type { ReactNode, Ref } from 'react';
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components/Button';

import { cx } from '@/lib/cx';

import styles from './fab.module.css';

export type FabSize = 'm' | 'l';

type FabBaseProps = Omit<
  AriaButtonProps,
  'children' | 'className' | 'style' | 'isPending' | 'aria-label'
> & {
  ref?: Ref<HTMLButtonElement>;
  icon: ReactNode;
  size?: FabSize;
  className?: string;
};

/** With a `label` it is the extended FAB; without one, `aria-label` is required. */
export type FabProps = FabBaseProps &
  ({ label: string; 'aria-label'?: string } | { label?: undefined; 'aria-label': string });

export function Fab({ icon, label, size = 'm', className, ...props }: FabProps) {
  return (
    <AriaButton
      {...props}
      className={cx(styles.fab, styles[size], label !== undefined && styles.extended, className)}
    >
      <span className={styles.icon} aria-hidden="true">
        {icon}
      </span>
      {label !== undefined ? <span className={styles.label}>{label}</span> : null}
    </AriaButton>
  );
}
