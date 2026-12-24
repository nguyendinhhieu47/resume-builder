'use client';

import type { ComponentProps, ReactNode } from 'react';

import { cx } from '@/lib/cx';

import styles from '../icon-button/icon-button.module.css';

export interface NativeIconButtonProps extends Omit<ComponentProps<'button'>, 'style' | 'children'> {
  /** The only name an icon-only control has. */
  'aria-label': string;
  variant?: 'standard' | 'filled' | 'tonal' | 'outlined';
  size?: 's' | 'm' | 'l';
  /** The icon. */
  children: ReactNode;
}

/** A plain `<button>` with the look of an IconButton, for pages that load no React Aria. */
export function NativeIconButton({
  variant = 'standard',
  size = 'm',
  type = 'button',
  className,
  ...props
}: NativeIconButtonProps) {
  return (
    <button
      {...props}
      type={type}
      data-native=""
      className={cx(styles.iconButton, styles[variant], styles[size], className)}
    />
  );
}
