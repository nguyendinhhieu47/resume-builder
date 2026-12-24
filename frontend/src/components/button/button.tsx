'use client';

import { useId, type ReactNode, type Ref } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components/Button';
import { ProgressBar } from 'react-aria-components/ProgressBar';

import { ButtonContent, buttonClassName, type ButtonSize, type ButtonVariant } from './button-parts';
import styles from './button.module.css';

export interface ButtonProps
  extends Omit<AriaButtonProps, 'children' | 'className' | 'style' | 'isPending'> {
  ref?: Ref<HTMLButtonElement>;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  /** Ignores presses and shows a spinner; the button keeps its width, name and focus. */
  isLoading?: boolean;
  className?: string;
  children: ReactNode;
}

export function Button({
  variant = 'filled',
  size = 'm',
  icon,
  isLoading,
  className,
  children,
  ...props
}: ButtonProps) {
  const labelId = useId();

  return (
    <AriaButton {...props} isPending={isLoading} className={buttonClassName(variant, size, className)}>
      <ButtonContent icon={icon} labelId={labelId}>
        {children}
      </ButtonContent>
      {isLoading ? (
        // Named by the button's own label, so no extra string is needed.
        <ProgressBar isIndeterminate aria-labelledby={labelId} className={styles.progress}>
          <LoaderCircle className={styles.spinner} aria-hidden="true" />
        </ProgressBar>
      ) : null}
    </AriaButton>
  );
}
