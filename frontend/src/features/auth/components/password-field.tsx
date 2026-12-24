'use client';

import { useState, type Ref } from 'react';
import { Eye, EyeOff } from 'lucide-react';

import { ToggleIconButton } from '@/components/icon-button';
import { TextField, type TextFieldProps } from '@/components/text-field';

export interface PasswordFieldProps
  extends Omit<TextFieldProps, 'type' | 'trailing'> {
  inputRef?: Ref<HTMLInputElement | HTMLTextAreaElement>;
  /** Names the reveal button; aria-pressed says whether the password shows. */
  revealLabel: string;
}

/** A password TextField with a button that shows what was typed. */
export function PasswordField({ revealLabel, ...props }: PasswordFieldProps) {
  const [isRevealed, setRevealed] = useState(false);

  return (
    <TextField
      {...props}
      type={isRevealed ? 'text' : 'password'}
      // A revealed password must not be autocorrected or sent to a spell checker.
      autoCorrect="off"
      spellCheck="false"
      trailing={
        <ToggleIconButton aria-label={revealLabel} isSelected={isRevealed} onChange={setRevealed}>
          {isRevealed ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </ToggleIconButton>
      }
    />
  );
}
