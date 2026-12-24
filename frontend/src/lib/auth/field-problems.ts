/**
 * @file field-problems.ts
 * @description What is wrong with a name, an email address or a new password as typed, by the schemas the
 * Server Actions apply. The answers are keys of `workspace.auth`.
 */

import {
  AccountNameSchema,
  ForgotPasswordRequestSchema,
  NewPasswordSchema,
} from '../../contracts/auth.contract.ts';

export function nameProblem(name: string): 'nameRequired' | 'nameTooShort' | 'nameTooLong' | undefined {
  if (!name.trim()) return 'nameRequired';
  const issue = AccountNameSchema.safeParse(name).error?.issues[0];
  return issue && (issue.code === 'too_big' ? 'nameTooLong' : 'nameTooShort');
}

export function emailProblem(email: string): 'emailRequired' | 'emailInvalid' | 'emailTooLong' | undefined {
  if (!email) return 'emailRequired';
  const issue = ForgotPasswordRequestSchema.safeParse({ email }).error?.issues[0];
  return issue && (issue.code === 'too_big' ? 'emailTooLong' : 'emailInvalid');
}

export function newPasswordProblem(
  password: string
): 'passwordRequired' | 'passwordTooShort' | 'passwordTooLong' | undefined {
  if (!password) return 'passwordRequired';
  const issue = NewPasswordSchema.safeParse(password).error?.issues[0];
  return issue && (issue.code === 'too_big' ? 'passwordTooLong' : 'passwordTooShort');
}
