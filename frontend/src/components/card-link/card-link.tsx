'use client';

import type { ComponentProps } from 'react';
import Link from 'next/link';

import type { StatusRole } from '@/lib/status-role';

import { cardClassName, type CardVariant } from '../card/card-parts';

export interface CardLinkProps extends Omit<ComponentProps<typeof Link>, 'style'> {
  variant?: CardVariant;
  status?: StatusRole;
}

/** A navigation link with the look of a Card. */
export function CardLink({ variant = 'filled', status, className, ...props }: CardLinkProps) {
  return <Link {...props} data-status={status} className={cardClassName(variant, true, className)} />;
}
