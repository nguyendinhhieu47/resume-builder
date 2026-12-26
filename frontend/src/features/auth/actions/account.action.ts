/**
 * @file account.action.ts
 * @description Server Actions for confirming an email address and resetting a forgotten password.
 * The ones that need a session go through `runWithFreshSession` in the browser.
 */

'use server';

import { cookies } from 'next/headers';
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

import { sessionAfterReset } from '../lib/reset-state';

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

/** The code with its address, or the token of the email's link. */
export type ResetPasswordParams = { newPassword: string } & ({ email: string; code: string } | { token: string });

export interface ResetPasswordOutcome {
  /** This browser was signed in, and its cookies are now gone: clear what it holds locally too. */
  signedOut: boolean;
}

export async function resetPasswordAction(
  params: ResetPasswordParams
): Promise<AccountResult<ResetPasswordOutcome>> {
  const password = NewPasswordSchema.safeParse(params.newPassword);
  if (!password.success) return { ok: false, code: 'VALIDATION_ERROR', meta: {} };
  let proof: { token: string } | { email: string; code: string };
  if ('token' in params) {
    if (!params.token) return { ok: false, code: 'RESET_LINK_INVALID', meta: {} };
    proof = { token: String(params.token) };
  } else {
    const email = ForgotPasswordRequestSchema.safeParse({ email: params.email });
    if (!email.success) return { ok: false, code: 'VALIDATION_ERROR', meta: {} };
    const code = normalizeCode(String(params.code));
    if (!code) return { ok: false, code: 'RESET_CODE_INVALID', meta: {} };
    proof = { email: email.data.email, code };
  }

  const result = await callAccountApi('/auth/password/reset', {
    body: { ...proof, newPassword: password.data, locale: await getLocale() },
  });
  if (!result.ok) return result;

  const { clearsCookies, signedOut } = sessionAfterReset(
    await readSessionUser(),
    (await cookies()).has('access_token')
  );
  if (clearsCookies) await clearAuthCookies();
  return { ok: true, data: { signedOut } };
}
