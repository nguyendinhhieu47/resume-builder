'use client';

import type { ReactNode, Ref } from 'react';
import { ToggleButton } from 'react-aria-components/ToggleButton';
import { ToggleButtonGroup } from 'react-aria-components/ToggleButtonGroup';

import { cx } from '@/lib/cx';

import styles from './segmented-button.module.css';

export interface SegmentedButtonItem<T extends string> {
  id: T;
  /** The visible text, and the accessible name of an icon-only segment. */
  label: string;
  icon?: ReactNode;
  count?: number;
  isIconOnly?: boolean;
  isDisabled?: boolean;
}

export interface SegmentedButtonProps<T extends string> {
  ref?: Ref<HTMLDivElement>;
  items: Array<SegmentedButtonItem<T>>;
  selectionMode?: 'single' | 'multiple';
  selectedKeys: T[];
  onSelectionChange: (keys: T[]) => void;
  disallowEmptySelection?: boolean;
  /** Disables every segment. */
  isDisabled?: boolean;
  'aria-label': string;
  className?: string;
}

/** A connected group of toggle buttons. Scrolls sideways when it does not fit. */
export function SegmentedButton<T extends string>({
  items,
  selectionMode = 'single',
  selectedKeys,
  onSelectionChange,
  disallowEmptySelection = true,
  'aria-label': ariaLabel,
  isDisabled,
  className,
  ref,
}: SegmentedButtonProps<T>) {
  return (
    <ToggleButtonGroup
      ref={ref}
      isDisabled={isDisabled}
      aria-label={ariaLabel}
      selectionMode={selectionMode}
      selectedKeys={selectedKeys}
      // Every key comes from `items`, so it is a T.
      onSelectionChange={(keys) => onSelectionChange(Array.from(keys) as T[])}
      disallowEmptySelection={disallowEmptySelection}
      className={cx(styles.group, className)}
    >
      {items.map((item) => (
        <ToggleButton
          key={item.id}
          id={item.id}
          isDisabled={isDisabled || item.isDisabled}
          aria-label={item.isIconOnly ? item.label : undefined}
          className={styles.segment}
        >
          {item.icon ? (
            <span className={styles.icon} aria-hidden="true">
              {item.icon}
            </span>
          ) : null}
          {item.isIconOnly ? null : (
            <span>
              {item.label}
              {item.count === undefined ? null : <> <span className={styles.count}>{item.count}</span></>}
            </span>
          )}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
