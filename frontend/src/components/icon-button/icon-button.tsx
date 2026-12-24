'use client';

import type { ReactNode, Ref } from 'react';
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components/Button';

import { cx } from '@/lib/cx';

import styles from './icon-button.module.css';

export type IconButtonVariant = 'standard' | 'filled' | 'tonal' | 'outlined';
export type IconButtonSize = 's' | 'm' | 'l';

export interface IconButtonProps
  extends Omit<AriaButtonProps, 'children' | 'className' | 'style' | 'isPending'> {
  /** The only name an icon-only control has. */
  'aria-label': string;
  ref?: Ref<HTMLButtonElement>;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  className?: string;
  /** The icon. */
  children: ReactNode;
}

export function IconButton({
  variant = 'standard',
  size = 'm',
  className,
  ...props
}: IconButtonProps) {
  return (
    <AriaButton {...props} className={cx(styles.iconButton, styles[variant], styles[size], className)} />
  );
}
