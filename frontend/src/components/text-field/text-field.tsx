'use client';

import type { ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { Input } from 'react-aria-components/Input';
import { Label } from 'react-aria-components/Label';
import { TextArea } from 'react-aria-components/TextArea';
import {
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
} from 'react-aria-components/TextField';

import { FieldMessages, fieldStyles, type FieldVariant } from '@/components/field';
import { cx } from '@/lib/cx';

export interface TextFieldProps
  extends Omit<AriaTextFieldProps, 'children' | 'className' | 'style' | 'type'> {
  label: string;
  variant?: FieldVariant;
  type?: 'text' | 'email' | 'password' | 'search' | 'url' | 'tel';
  multiline?: boolean;
  /** The smallest height of a multiline field, in lines of text. */
  rows?: number;
  supportingText?: ReactNode;
  /** Makes the field invalid. */
  errorMessage?: ReactNode;
  leadingIcon?: ReactNode;
  /** A control at the end of the field, such as a password reveal button. */
  trailing?: ReactNode;
  placeholder?: string;
  /** Hides the label from sight; it stays the field's accessible name. */
  hideLabel?: boolean;
  className?: string;
}

export function TextField({
  label,
  variant = 'filled',
  multiline,
  rows = 3,
  supportingText,
  errorMessage,
  leadingIcon,
  trailing,
  placeholder,
  hideLabel,
  isInvalid,
  className,
  ...props
}: TextFieldProps) {
  return (
    <AriaTextField
      {...props}
      isInvalid={errorMessage ? true : isInvalid}
      className={cx(fieldStyles.field, fieldStyles[variant], hideLabel && fieldStyles.hideLabel, className)}
    >
      <div className={fieldStyles.container}>
        {leadingIcon ? (
          <span className={fieldStyles.icon} aria-hidden="true">
            {leadingIcon}
          </span>
        ) : null}
        <div className={fieldStyles.control}>
          {multiline ? (
            <TextArea
              rows={rows}
              placeholder={placeholder || ' '}
              className={fieldStyles.input}
              style={{ ['--field-rows' as string]: rows }}
            />
          ) : (
            <Input placeholder={placeholder || ' '} className={fieldStyles.input} />
          )}
          {/* After the input: CSS floats the label from the input's state. */}
          <Label className={fieldStyles.label}>{label}</Label>
        </div>
        <span className={fieldStyles.errorIcon} aria-hidden="true">
          <CircleAlert />
        </span>
        {trailing ? <span className={fieldStyles.trailing}>{trailing}</span> : null}
      </div>
      <FieldMessages supportingText={supportingText} errorMessage={errorMessage} />
    </AriaTextField>
  );
}
