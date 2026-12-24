import type { ComponentProps } from 'react';

import { cx } from '@/lib/cx';

import styles from './divider.module.css';

export interface DividerProps extends Omit<ComponentProps<'hr'>, 'children' | 'className' | 'style' | 'role'> {
  orientation?: 'horizontal' | 'vertical';
  /** Stops short of both ends. */
  inset?: boolean;
  className?: string;
}

/** An `<hr>`; upright, a `div` with the same role, since `<hr>` is horizontal. No React Aria. */
export function Divider({ orientation = 'horizontal', inset, className, ref, ...props }: DividerProps) {
  const classes = cx(styles.divider, styles[orientation], inset && styles.inset, className);

  if (orientation === 'horizontal') return <hr {...props} ref={ref} className={classes} />;

  return (
    <div
      {...(props as ComponentProps<'div'>)}
      ref={ref as ComponentProps<'div'>['ref']}
      role="separator"
      aria-orientation="vertical"
      className={classes}
    />
  );
}
