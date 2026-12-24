'use client';

import type { ReactNode, Ref } from 'react';
import {
  ToggleButton,
  type ToggleButtonProps as AriaToggleButtonProps,
} from 'react-aria-components/ToggleButton';

import { cx } from '@/lib/cx';

import type { IconButtonSize, IconButtonVariant } from './icon-button';
import styles from './icon-button.module.css';

export interface ToggleIconButtonProps
  extends Omit<AriaToggleButtonProps, 'children' | 'className' | 'style'> {
  /** Name the thing toggled ("Favourite"), not the state: aria-pressed already says that. */
  'aria-label': string;
  ref?: Ref<HTMLButtonElement>;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  className?: string;
  /** The icon. */
  children: ReactNode;
}

export function ToggleIconButton({
  variant = 'standard',
  size = 'm',
  className,
  ...props
}: ToggleIconButtonProps) {
  return (
    <ToggleButton {...props} className={cx(styles.iconButton, styles[variant], styles[size], className)} />
  );
}
