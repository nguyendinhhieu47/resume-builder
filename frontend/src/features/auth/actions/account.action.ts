/**
 * @file account.action.ts
 * @description Server Actions for confirming an email address and resetting a forgotten password.
 * The ones that need a session go through `runWithFreshSession` in the browser.
 */

'use server';

import { getLocale } from 'next-intl/server';

import {
  AuthUserSchema,
  ForgotPasswordRequestSchema,
  NewPasswordSchema,
  type AuthUser,
} from '@/contracts/auth.contract';
import { normalizeCode } from '@/lib/account-code';
import { callAccountApi } from '@/lib/auth/account-api';
import type { AccountResult } from '@/lib/auth/account-result';
import { clearAuthCookies, readSessionUser } from '@/lib/auth/session';

/** Emails a confirmation code to the signed-in person's address. */
export async function sendVerificationAction(): Promise<AccountResult> {
  return callAccountApi('/auth/email/verification/send', { body: { locale: await getLocale() } });
}

export async function confirmEmailAction(code: string): Promise<AccountResult<AuthUser>> {
  const normalized = normalizeCode(String(code));
  if (!normalized) return { ok: false, code: 'CODE_INVALID', meta: {} };
  return callAccountApi<AuthUser>('/auth/email/verification/confirm', {
    body: { code: normalized },
    schema: AuthUserSchema,
  });
}

/** Answers the same whether or not the address has an account. */
export async function forgotPasswordAction(email: string): Promise<AccountResult> {
  const parsed = ForgotPasswordRequestSchema.safeParse({ email });
  if (!parsed.success) return { ok: false, code: 'VALIDATION_ERROR', meta: {} };
  return callAccountApi('/auth/password/forgot', {
    body: { email: parsed.data.email, locale: await getLocale() },
  });
}

export interface ResetPasswordParams {
  email: string;
  code: string;
  newPassword: string;
}

export interface ResetPasswordOutcome {
  /** This browser was signed in, and its cookies are now gone: clear what it holds locally too. */
  signedOut: boolean;
}

export async function resetPasswordAction(
  params: ResetPasswordParams
): Promise<AccountResult<ResetPasswordOutcome>> {
  const email = ForgotPasswordRequestSchema.safeParse({ email: params.email });
  const password = NewPasswordSchema.safeParse(params.newPassword);
  const code = normalizeCode(String(params.code));
  if (!email.success || !password.success) return { ok: false, code: 'VALIDATION_ERROR', meta: {} };
  if (!code) return { ok: false, code: 'RESET_CODE_INVALID', meta: {} };

  const result = await callAccountApi('/auth/password/reset', {
    body: { email: email.data.email, code, newPassword: password.data, locale: await getLocale() },
  });
  if (!result.ok) return result;

  // The reset ended every session of the account, so a signed-in browser must not keep its cookies.
  // A guest keeps theirs: signing in next offers to move the guest's work into the account.
  const user = await readSessionUser();
  const signedOut = Boolean(user && !user.isAnonymous);
  if (signedOut) await clearAuthCookies();
  return { ok: true, data: { signedOut } };
}
