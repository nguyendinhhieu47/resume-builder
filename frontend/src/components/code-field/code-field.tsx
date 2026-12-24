'use client';

import { useRef, type ClipboardEvent, type CompositionEvent, type ReactNode, type Ref } from 'react';
import { Input } from 'react-aria-components/Input';
import { Label } from 'react-aria-components/Label';
import { TextField as AriaTextField, type TextFieldProps as AriaTextFieldProps } from 'react-aria-components/TextField';

import { FieldMessages } from '@/components/field';
import { CODE_LENGTH, nextCodeInput, normalizeCode } from '@/lib/account-code';
import { cx } from '@/lib/cx';

import styles from './code-field.module.css';

export interface CodeFieldProps
  extends Omit<
    AriaTextFieldProps,
    'children' | 'className' | 'style' | 'type' | 'value' | 'defaultValue' | 'onChange' | 'maxLength' | 'inputMode'
  > {
  ref?: Ref<HTMLDivElement>;
  inputRef?: Ref<HTMLInputElement>;
  label: string;
  value: string;
  /** Gets digits only, except while an input method is still composing. */
  onChange: (value: string) => void;
  /** Runs once each time the field comes to hold a whole new code, typed, pasted or filled in. */
  onComplete?: (code: string) => void;
  description?: ReactNode;
  /** Makes the field invalid. */
  errorMessage?: ReactNode;
  className?: string;
}

const CELLS = Array.from({ length: CODE_LENGTH }, (_, index) => index);

/**
 * The field for a 6-digit code from an email. It is one text input whose digits are spaced to stand
 * in six boxes; the boxes are only drawn behind it.
 */
export function CodeField({
  label,
  value,
  onChange,
  onComplete,
  description,
  errorMessage,
  isInvalid,
  autoComplete = 'one-time-code',
  validationBehavior = 'aria',
  className,
  inputRef,
  ...props
}: CodeFieldProps) {
  const isComposing = useRef(false);
  // The last clean digits while an input method composes: `value` can hold its raw text then.
  const settled = useRef('');

  const enter = (previous: string, typed: string) => {
    const next = nextCodeInput(previous, typed);
    settled.current = next.value;
    onChange(next.value);
    if (next.completed) onComplete?.(next.completed);
  };

  const onType = (typed: string) => {
    if (!isComposing.current) enter(value, typed);
    // Some phone keyboards compose plain digits too, and end only when the field loses focus.
    else if (nextCodeInput(settled.current, typed).value === typed) enter(settled.current, typed);
    // Rewriting the text under an input method would make it type everything twice.
    else onChange(typed);
  };

  const onCompositionStart = () => {
    isComposing.current = true;
    settled.current = value;
  };

  const onCompositionEnd = (event: CompositionEvent<HTMLInputElement>) => {
    isComposing.current = false;
    enter(settled.current, event.currentTarget.value);
  };

  // A whole code replaces what is there, wherever the caret stands.
  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const code = normalizeCode(event.clipboardData.getData('text'));
    if (!code || props.isReadOnly || props.isDisabled) return;
    event.preventDefault();
    enter(value, code);
  };

  return (
    <AriaTextField
      {...props}
      value={value}
      onChange={onType}
      autoComplete={autoComplete}
      inputMode="numeric"
      // Room for "123 456" and "1 2 3 4 5 6"; the field itself keeps six digits.
      maxLength={16}
      validationBehavior={validationBehavior}
      isInvalid={errorMessage ? true : isInvalid}
      className={cx(styles.field, className)}
    >
      <Label className={styles.label}>{label}</Label>
      <div className={styles.control}>
        <div className={styles.cells} aria-hidden="true">
          {CELLS.map((index) => (
            <span key={index} className={styles.cell} data-filled={index < value.length || undefined} />
          ))}
        </div>
        <Input
          ref={inputRef}
          className={styles.input}
          onPaste={onPaste}
          onCompositionStart={onCompositionStart}
          onCompositionEnd={onCompositionEnd}
        />
      </div>
      <FieldMessages supportingText={description} errorMessage={errorMessage} errorClassName={styles.message} />
    </AriaTextField>
  );
}
