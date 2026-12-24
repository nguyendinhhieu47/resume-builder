'use client';

import type { ComponentProps, MouseEvent, ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';

import { ButtonContent, buttonClassName, type ButtonSize, type ButtonVariant } from '../button/button-parts';
import styles from '../button/button.module.css';

export interface NativeButtonProps extends Omit<ComponentProps<'button'>, 'style'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  /** Ignores clicks and shows a spinner; the button keeps its width and focus. */
  isLoading?: boolean;
  children: ReactNode;
}

/** A plain `<button>` with the look of a Button, for pages that load no React Aria. */
export function NativeButton({
  variant = 'filled',
  size = 'm',
  icon,
  isLoading,
  type = 'button',
  className,
  children,
  onClick,
  ...props
}: NativeButtonProps) {
  // Not `disabled`, which would drop the focus. Preventing the default also stops a form submit.
  const ignore = (event: MouseEvent) => event.preventDefault();

  return (
    <button
      {...props}
      type={type}
      data-native=""
      data-pending={isLoading || undefined}
      aria-disabled={isLoading || undefined}
      onClick={isLoading ? ignore : onClick}
      className={buttonClassName(variant, size, className)}
    >
      <ButtonContent icon={icon}>{children}</ButtonContent>
      {isLoading ? (
        <span className={styles.progress} aria-hidden="true">
          <LoaderCircle className={styles.spinner} />
        </span>
      ) : null}
    </button>
  );
}
