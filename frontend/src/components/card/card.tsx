'use client';

import type { ComponentProps } from 'react';

import type { StatusRole } from '@/lib/status-role';

import { cardClassName, type CardVariant } from './card-parts';

export interface CardProps extends ComponentProps<'div'> {
  variant?: CardVariant;
  status?: StatusRole;
}

export function Card({ variant = 'filled', status, className, ...props }: CardProps) {
  return <div {...props} data-status={status} className={cardClassName(variant, false, className)} />;
}
