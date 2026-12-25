'use client';

import { memo, useCallback, useLayoutEffect, useRef } from 'react';

import { Select, type SelectProps } from '@/components/select';
import { TextField, type TextFieldProps } from '@/components/text-field';

/*
 * Each key press changes the CV, and with it the whole form renders again. These two render only
 * when what they show has changed, so that a key press costs one field and not all of them.
 */

/** The same function for good; it calls the one of the latest render. */
export function useLatestCallback<Args extends unknown[]>(callback: ((...args: Args) => void) | undefined) {
  const latest = useRef(callback);
  useLayoutEffect(() => {
    latest.current = callback;
  });
  return useCallback((...args: Args) => latest.current?.(...args), []);
}

const MemoTextField = memo(TextField);

export function FormField({ onChange, ...props }: Omit<TextFieldProps, 'onBlur' | 'onFocus' | 'onKeyDown'>) {
  return <MemoTextField {...props} onChange={useLatestCallback(onChange)} />;
}

const MemoSelect = memo(Select) as typeof Select;

/** `items` has to be the same array from render to render. */
export function FormSelect<Id extends string>({ onSelectionChange, ...props }: SelectProps<Id>) {
  return <MemoSelect {...props} onSelectionChange={useLatestCallback(onSelectionChange)} />;
}
