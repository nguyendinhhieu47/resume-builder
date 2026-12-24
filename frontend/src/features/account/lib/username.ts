/**
 * @file username.ts
 * @description What is wrong with a username whoever asks for it. The length and the reserved names
 * are left to the server (`ValidateUsername` in backend/internal/modules/identity/domain/username.go):
 * a person may take back a name they had before those rules, and only the server knows which.
 */

import { USERNAME_PATTERN } from '../../../contracts/auth.contract.ts';

export type UsernameProblem = 'length' | 'format';

export function usernameProblem(value: string): UsernameProblem | null {
  if (!value) return 'length';
  return USERNAME_PATTERN.test(value) ? null : 'format';
}
