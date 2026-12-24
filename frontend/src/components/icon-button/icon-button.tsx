'use client';

import type { ReactNode, Ref } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components/Button';
import { ProgressBar } from 'react-aria-components/ProgressBar';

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
  /** Ignores presses and shows a spinner; the button keeps its size, name and focus. */
  isLoading?: boolean;
  /** What is announced while loading. Without it, the button's own name. */
  loadingLabel?: string;
  className?: string;
  /** The icon. */
  children: ReactNode;
}

export function IconButton({
  variant = 'standard',
  size = 'm',
  isLoading,
  loadingLabel,
  className,
  children,
  ...props
}: IconButtonProps) {
  return (
    <AriaButton
      {...props}
      isPending={isLoading}
      className={cx(styles.iconButton, styles[variant], styles[size], className)}
    >
      {children}
      {isLoading ? (
        <ProgressBar
          isIndeterminate
          aria-label={loadingLabel ?? props['aria-label']}
          className={styles.progress}
        >
          <LoaderCircle aria-hidden="true" />
        </ProgressBar>
      ) : null}
    </AriaButton>
  );
}
