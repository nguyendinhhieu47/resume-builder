/**
 * @file account-page.action.ts
 * @description Server Actions of the account page. All need a session, so the browser calls them
 * through `runWithFreshSession`. New session tokens go into cookies here and are never returned.
 */

'use server';

import { getLocale } from 'next-intl/server';

import {
  AuthResponseSchema,
  AuthUserSchema,
  ChangeEmailRequestSchema,
  ChangePasswordRequestSchema,
  DeleteAccountRequestSchema,
  UpdateProfileRequestSchema,
  type AuthResponse,
  type AuthUser,
  type ChangeEmailRequest,
  type ChangePasswordRequest,
  type DeleteAccountRequest,
  type UpdateProfileRequest,
} from '@/contracts/auth.contract';
import { normalizeCode } from '@/lib/account-code';
import { callAccountApi } from '@/lib/auth/account-api';
import type { AccountRefusal, AccountResult } from '@/lib/auth/account-result';
import { isSessionRemembered, setAuthCookies, updateSessionUser } from '@/lib/auth/session';

// Checked again because anyone can call a Server Action with anything.
const INVALID: AccountRefusal = { ok: false, code: 'VALIDATION_ERROR', meta: {} };

export async function updateProfileAction(changes: UpdateProfileRequest): Promise<AccountResult<AuthUser>> {
  const parsed = UpdateProfileRequestSchema.safeParse(changes);
  if (!parsed.success) return INVALID;
  const result = await callAccountApi<AuthUser>('/auth/profile', {
    method: 'PATCH',
    body: parsed.data,
    schema: AuthUserSchema,
  });
  if (result.ok) await updateSessionUser(result.data);
  return result;
}

/** Emails a code to the new address, which the answer names as `pendingEmail`. */
export async function requestEmailChangeAction(request: ChangeEmailRequest): Promise<AccountResult<AuthUser>> {
  const parsed = ChangeEmailRequestSchema.safeParse(request);
  if (!parsed.success) return INVALID;
  const { email, currentPassword } = parsed.data;
  return callAccountApi<AuthUser>('/auth/email/change', {
    body: { newEmail: email, currentPassword, locale: await getLocale() },
    schema: AuthUserSchema,
  });
}

export async function resendEmailChangeAction(): Promise<AccountResult> {
  return callAccountApi('/auth/email/change/resend', { body: { locale: await getLocale() } });
}

export async function confirmEmailChangeAction(code: string): Promise<AccountResult<AuthUser>> {
  const normalized = normalizeCode(String(code));
  if (!normalized) return { ok: false, code: 'CODE_INVALID', meta: {} };
  const result = await callAccountApi<AuthUser>('/auth/email/change/confirm', {
    body: { code: normalized, locale: await getLocale() },
    schema: AuthUserSchema,
  });
  if (result.ok) await updateSessionUser(result.data);
  return result;
}

export async function cancelEmailChangeAction(): Promise<AccountResult> {
  return callAccountApi('/auth/email/change', { method: 'DELETE' });
}

/** Keeps this browser signed in with the tokens that replace its old ones. */
async function keepSession(result: AccountResult<AuthResponse>): Promise<AccountResult> {
  if (!result.ok) return result;
  const { accessToken, refreshToken, user } = result.data;
  await setAuthCookies(accessToken, refreshToken, user, { rememberMe: await isSessionRemembered() });
  return { ok: true, data: null };
}

/** Also signs every other device out. */
export async function changePasswordAction(request: ChangePasswordRequest): Promise<AccountResult> {
  const parsed = ChangePasswordRequestSchema.safeParse(request);
  if (!parsed.success) return INVALID;
  return keepSession(
    await callAccountApi<AuthResponse>('/auth/password/change', {
      body: { ...parsed.data, locale: await getLocale() },
      schema: AuthResponseSchema,
    })
  );
}

export async function signOutOthersAction(): Promise<AccountResult> {
  return keepSession(
    await callAccountApi<AuthResponse>('/auth/sessions/revoke-others', { schema: AuthResponseSchema })
  );
}

/**
 * Leaves the cookies to the sign-out that follows in the browser: removing them here would render
 * the page again without a user, and that sends the person to sign in.
 */
export async function deleteAccountAction(request: DeleteAccountRequest): Promise<AccountResult> {
  const parsed = DeleteAccountRequestSchema.safeParse(request);
  if (!parsed.success) return INVALID;
  return callAccountApi('/auth/account/delete', {
    body: { ...parsed.data, locale: await getLocale() },
  });
}
