/**
 * @file account-code.ts
 * @description The 6-digit codes sent by email, as people type and paste them.
 */

export const CODE_LENGTH = 6;

const SPACE_OR_DASH = /[\p{White_Space}\p{Pd}]/gu;

/** Full-width digits come from Japanese and Chinese keyboards. */
function toAsciiDigits(text: string): string {
  return text.replace(/[０-９]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0xfee0));
}

/**
 * The six digits of a typed or pasted code, or null when it is not one. The same rules as
 * `NormalizeCode` in backend/internal/modules/identity/domain/challenge.go.
 */
export function normalizeCode(raw: string): string | null {
  const digits = toAsciiDigits(raw.replace(SPACE_OR_DASH, ''));
  return /^[0-9]{6}$/.test(digits) ? digits : null;
}

export interface CodeInput {
  /** What the field holds now: ASCII digits only. */
  value: string;
  /** The code, when this change completed it. */
  completed: string | null;
}

/** What a change of the code field from `previous` to `typed` does. */
export function nextCodeInput(previous: string, typed: string): CodeInput {
  const digits = toAsciiDigits(typed).replace(/[^0-9]/g, '');
  if (digits.length > CODE_LENGTH) {
    // Too many digits: a full field takes no more, and what is cut from a paste is not a code.
    const isFull = previous.length === CODE_LENGTH;
    return { value: isFull ? previous : digits.slice(0, CODE_LENGTH), completed: null };
  }
  const isNew = digits.length === CODE_LENGTH && digits !== previous;
  return { value: digits, completed: isNew ? digits : null };
}
