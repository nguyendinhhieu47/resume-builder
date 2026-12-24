'use client';

import type { ReactNode, Ref } from 'react';
import { CircleAlert } from 'lucide-react';
import { Label } from 'react-aria-components/Label';
import {
  RadioGroup as AriaRadioGroup,
  type RadioGroupProps as AriaRadioGroupProps,
} from 'react-aria-components/RadioGroup';

import { FieldMessages } from '@/components/field';
import { cx } from '@/lib/cx';

import styles from './radio-group.module.css';

export interface RadioGroupProps
  extends Omit<AriaRadioGroupProps, 'children' | 'className' | 'style'> {
  ref?: Ref<HTMLDivElement>;
  label: string;
  /** Makes the group invalid and says why. */
  errorMessage?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function RadioGroup({
  label,
  errorMessage,
  isInvalid,
  validationBehavior = 'aria',
  className,
  children,
  ...props
}: RadioGroupProps) {
  return (
    <AriaRadioGroup
      {...props}
      validationBehavior={validationBehavior}
      isInvalid={errorMessage ? true : isInvalid}
      className={cx(styles.group, className)}
    >
      <Label className={styles.groupLabel}>
        {label}
        <CircleAlert className={styles.errorIcon} aria-hidden="true" />
      </Label>
      <div className={styles.options}>{children}</div>
      <FieldMessages errorMessage={errorMessage} errorClassName={styles.message} />
    </AriaRadioGroup>
  );
}
