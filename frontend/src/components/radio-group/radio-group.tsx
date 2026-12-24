'use client';

import type { ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { Label } from 'react-aria-components/Label';
import {
  RadioGroup as AriaRadioGroup,
  type RadioGroupProps as AriaRadioGroupProps,
} from 'react-aria-components/RadioGroup';

import { cx } from '@/lib/cx';

import styles from './radio-group.module.css';

export interface RadioGroupProps
  extends Omit<AriaRadioGroupProps, 'children' | 'className' | 'style'> {
  label: string;
  className?: string;
  children: ReactNode;
}

export function RadioGroup({ label, className, children, ...props }: RadioGroupProps) {
  return (
    <AriaRadioGroup {...props} className={cx(styles.group, className)}>
      <Label className={styles.groupLabel}>
        {label}
        <CircleAlert className={styles.errorIcon} aria-hidden="true" />
      </Label>
      <div className={styles.options}>{children}</div>
    </AriaRadioGroup>
  );
}
