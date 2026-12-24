'use client';

import type { ReactNode, Ref } from 'react';
import { Check } from 'lucide-react';
import {
  ToggleButton,
  type ToggleButtonProps as AriaToggleButtonProps,
} from 'react-aria-components/ToggleButton';

import { cx } from '@/lib/cx';

import styles from './chip.module.css';

export interface FilterChipProps
  extends Omit<AriaToggleButtonProps, 'children' | 'className' | 'style'> {
  ref?: Ref<HTMLButtonElement>;
  icon?: ReactNode;
  /** How many items the filter matches; part of the chip's accessible name. */
  count?: number;
  className?: string;
  children: ReactNode;
}

export function FilterChip({ icon, count, className, children, ...props }: FilterChipProps) {
  return (
    <ToggleButton {...props} className={cx(styles.chip, styles.pressable, styles.filter, className)}>
      {({ isSelected }) => (
        <>
          {isSelected || icon ? (
            <span className={styles.icon} aria-hidden="true">
              {isSelected ? <Check /> : icon}
            </span>
          ) : null}
          {/* Inline text with a real space, so the name reads "All 4", not "All4". */}
          <span className={styles.label}>
            {children}
            {count === undefined ? null : <> <span className={styles.count}>{count}</span></>}
          </span>
        </>
      )}
    </ToggleButton>
  );
}
