'use client';

import type { ReactNode, Ref } from 'react';
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components/Button';

import type { StatusRole } from '@/lib/status-role';

import { cardClassName, type CardVariant } from '../card/card-parts';
import styles from '../card/card.module.css';

export interface CardButtonProps
  extends Omit<AriaButtonProps, 'children' | 'className' | 'style' | 'isPending'> {
  ref?: Ref<HTMLButtonElement>;
  variant?: CardVariant;
  status?: StatusRole;
  className?: string;
  /** Phrasing content only, as in any button. */
  children: ReactNode;
}

export function CardButton({ variant = 'filled', status, className, children, ...props }: CardButtonProps) {
  return (
    <AriaButton {...props} data-status={status} className={cardClassName(variant, true, className)}>
      {/* One block child, so the button's column can pin it to the top without splitting text. */}
      <span className={styles.body}>{children}</span>
    </AriaButton>
  );
}
