'use client';

import { useTranslations } from 'next-intl';

import type { AccountErrorMessage } from '@/lib/auth/account-errors';

/** Puts an account error into words; nothing for no error. */
export function useAccountMessage(): (error: AccountErrorMessage | null | undefined) => string | null | undefined {
  const t = useTranslations('workspace.auth');
  return (error) => error && t(error.key, error.values);
}
