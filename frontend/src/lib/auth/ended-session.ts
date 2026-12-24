/**
 * Remembers, per tab, the account that was signed in, to notice when its session ends without the
 * person signing out. What they had open is still theirs then: nothing goes on as a guest until
 * they sign in or choose to.
 */

import { registerWorkspaceCleanupHook } from '../workspace/storage.ts';
import { readClientUserCookie } from '../workspace/types.ts';

/** In `sessionStorage`, so that it is of this tab and survives a reload. */
const ACCOUNT_KEY = 'ezcv_tab_account';

/** `rememberMe` says which storage its work is in. */
export interface EndedAccount {
  id: string;
  rememberMe: boolean;
}

/** As text. Only what the storage did not take (blocked or full). */
let unstored: string | null = null;

function remember(account: EndedAccount | null): void {
  unstored = null;
  const text = account && JSON.stringify(account);
  try {
    const { sessionStorage } = window;
    if (text === null) sessionStorage.removeItem(ACCOUNT_KEY);
    else if (sessionStorage.getItem(ACCOUNT_KEY) !== text) sessionStorage.setItem(ACCOUNT_KEY, text);
  } catch {
    unstored = text;
  }
}

function recall(): EndedAccount | null {
  try {
    const account = JSON.parse(unstored ?? window.sessionStorage.getItem(ACCOUNT_KEY) ?? 'null') as EndedAccount | null;
    return account?.id ? account : null;
  } catch {
    return null;
  }
}

/** The account whose session ended in this tab, or null when somebody is here or nobody was. */
export function endedAccount(): EndedAccount | null {
  if (typeof window === 'undefined') return null;
  const user = readClientUserCookie();
  if (!user) return recall();
  remember(user.isAnonymous ? null : { id: user.id, rememberMe: Boolean(user.rememberMe) });
  return null;
}

export const endedAccountId = (): string | null => endedAccount()?.id ?? null;

/** The person chose to go on without the account whose session ended. */
export function continueAsGuest(): void {
  if (typeof window !== 'undefined') remember(null);
}

// Signing out by choice: nobody is waited for. A guest who starts anew says nothing about them.
registerWorkspaceCleanupHook((whose) => {
  if (whose === 'everyone') continueAsGuest();
});

/**
 * Call it when a request is made. The returned function tells whether the person it was made for
 * is still the one it would be sent for. A guest may meanwhile have become another guest, or the
 * account with the same id, which is what signing up gives.
 */
export function rememberSender(): () => boolean {
  const before = readClientUserCookie();
  return () => {
    const now = readClientUserCookie();
    if (!before) return true;
    if (before.isAnonymous && (!now || now.isAnonymous)) return true;
    return now?.id === before.id;
  };
}
