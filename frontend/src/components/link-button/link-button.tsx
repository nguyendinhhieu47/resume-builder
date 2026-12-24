'use client';

import type { ComponentProps, ReactNode } from 'react';
import Link from 'next/link';

import { ButtonContent, buttonClassName, type ButtonSize, type ButtonVariant } from '../button/button-parts';

export interface LinkButtonProps extends Omit<ComponentProps<typeof Link>, 'style'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  children: ReactNode;
}

/** A navigation link with the look of a Button. */
export function LinkButton({
  variant = 'filled',
  size = 'm',
  icon,
  className,
  children,
  ...props
}: LinkButtonProps) {
  return (
    <Link {...props} className={buttonClassName(variant, size, className)}>
      <ButtonContent icon={icon}>{children}</ButtonContent>
    </Link>
  );
}
