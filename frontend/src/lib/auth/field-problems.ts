/**
 * @file field-problems.ts
 * @description What is wrong with an email address or a new password as typed, by the schemas the
 * Server Actions apply. The answers are keys of `workspace.auth`.
 */

import { ForgotPasswordRequestSchema, NewPasswordSchema } from '../../contracts/auth.contract.ts';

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
