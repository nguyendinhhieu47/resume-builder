'use client';

import { useId, type MouseEvent, type ReactNode, type Ref } from 'react';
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
  ref?: Ref<HTMLDivElement>;
  /** The input, or the textarea of a multiline field. */
  inputRef?: Ref<HTMLInputElement | HTMLTextAreaElement>;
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
  /** Values the browser offers while typing in a one-line field; any other text stays possible. */
  suggestions?: readonly string[];
  /** Hides the label from sight; it stays the field's accessible name. */
  hideLabel?: boolean;
  className?: string;
}

/** The icons and padding around the input are part of the field: pressing them focuses it. */
function focusInput(event: MouseEvent<HTMLDivElement>) {
  // React events also bubble out of portals, such as a menu opened from `trailing`.
  if (!event.currentTarget.contains(event.target as Node)) return;
  // The input and its label do this themselves; a trailing control keeps its own press.
  if (event.button !== 0 || (event.target as Element).closest('input, textarea, label, [data-trailing]')) return;
  // Also keeps an already focused input from blurring and the label from dropping for a moment.
  event.preventDefault();
  event.currentTarget.querySelector<HTMLElement>('input, textarea')?.focus();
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
  suggestions,
  hideLabel,
  isInvalid,
  validationBehavior = 'aria',
  className,
  inputRef,
  ...props
}: TextFieldProps) {
  const listId = useId();

  return (
    <AriaTextField
      {...props}
      validationBehavior={validationBehavior}
      isInvalid={errorMessage ? true : isInvalid}
      className={cx(fieldStyles.field, fieldStyles[variant], hideLabel && fieldStyles.hideLabel, className)}
    >
      <div className={fieldStyles.container} onMouseDown={focusInput}>
        {leadingIcon ? (
          <span className={fieldStyles.icon} aria-hidden="true">
            {leadingIcon}
          </span>
        ) : null}
        <div className={fieldStyles.control}>
          {multiline ? (
            <TextArea
              // Only one of the two is rendered, so the ref gets that one's element.
              ref={inputRef as Ref<HTMLTextAreaElement>}
              rows={rows}
              placeholder={placeholder || ' '}
              className={fieldStyles.input}
              style={{ ['--field-rows' as string]: rows }}
            />
          ) : (
            <Input
              ref={inputRef as Ref<HTMLInputElement>}
              placeholder={placeholder || ' '}
              list={suggestions ? listId : undefined}
              className={fieldStyles.input}
            />
          )}
          {/* After the input: CSS floats the label from the input's state. */}
          <Label className={fieldStyles.label}>{label}</Label>
          {suggestions ? (
            <datalist id={listId}>
              {suggestions.map((value) => (
                <option key={value} value={value} />
              ))}
            </datalist>
          ) : null}
        </div>
        <span className={fieldStyles.errorIcon} aria-hidden="true">
          <CircleAlert />
        </span>
        {trailing ? <span className={fieldStyles.trailing} data-trailing="">{trailing}</span> : null}
      </div>
      <FieldMessages supportingText={supportingText} errorMessage={errorMessage} />
    </AriaTextField>
  );
}
