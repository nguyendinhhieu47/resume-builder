'use client';

import type { ReactNode } from 'react';
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components/Button';

import type { StatusRole } from '@/lib/status-role';

import { cardClassName, type CardVariant } from './card-parts';

export interface CardButtonProps
  extends Omit<AriaButtonProps, 'children' | 'className' | 'style' | 'isPending'> {
  variant?: CardVariant;
  status?: StatusRole;
  className?: string;
  /** Phrasing content only, as in any button. */
  children: ReactNode;
}

export function CardButton({ variant = 'filled', status, className, ...props }: CardButtonProps) {
  return <AriaButton {...props} data-status={status} className={cardClassName(variant, true, className)} />;
}
