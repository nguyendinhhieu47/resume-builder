'use client';

import type { ReactNode, Ref } from 'react';
import { X } from 'lucide-react';
import { Button as AriaButton } from 'react-aria-components/Button';

import { cx } from '@/lib/cx';

import styles from './chip.module.css';

export interface InputChipProps {
  children: ReactNode;
  onRemove: () => void;
  /** Names the remove button; include what it removes ("Remove React"). */
  removeLabel: string;
  ref?: Ref<HTMLSpanElement>;
  className?: string;
}

/** Something the user entered, with a button that takes it away. */
export function InputChip({ children, onRemove, removeLabel, className, ref }: InputChipProps) {
  return (
    <span ref={ref} className={cx(styles.chip, styles.input, className)}>
      <span className={styles.label}>{children}</span>
      <AriaButton className={styles.remove} aria-label={removeLabel} onPress={onRemove}>
        <X aria-hidden="true" />
      </AriaButton>
    </span>
  );
}
