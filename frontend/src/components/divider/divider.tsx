'use client';

import { Separator, type SeparatorProps } from 'react-aria-components/Separator';

import { cx } from '@/lib/cx';

import styles from './divider.module.css';

export interface DividerProps extends Omit<SeparatorProps, 'className' | 'style' | 'orientation'> {
  orientation?: 'horizontal' | 'vertical';
  /** Stops short of both ends. */
  inset?: boolean;
  className?: string;
}

export function Divider({ orientation = 'horizontal', inset, className, ...props }: DividerProps) {
  return (
    <Separator
      {...props}
      orientation={orientation}
      className={cx(styles.divider, styles[orientation], inset && styles.inset, className)}
    />
  );
}
