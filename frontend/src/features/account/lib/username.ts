/**
 * @file username.ts
 * @description The rules for a username being set, the same as `ValidateUsername` in
 * backend/internal/modules/identity/domain/username.go. The server decides; this only answers
 * sooner. Names from before the rules stay valid until they are changed.
 */

import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
} from '../../../contracts/auth.contract.ts';

export type UsernameProblem = 'length' | 'format' | 'reserved';

const RESERVED = new Set(
  (
    'account admin administrator api app auth billing blog contact dashboard docs documents ezcv guest ' +
    'help home info login logout mail moderator null official pricing privacy public register root ' +
    'security settings share staff status support system team terms undefined www'
  ).split(' ')
);

export function usernameProblem(value: string): UsernameProblem | null {
  if (value.length < USERNAME_MIN_LENGTH || value.length > USERNAME_MAX_LENGTH) return 'length';
  if (!USERNAME_PATTERN.test(value)) return 'format';
  return RESERVED.has(value) || value.startsWith('guest-') ? 'reserved' : null;
}
