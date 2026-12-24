/** Who the account menu is about. `hint` and `label` are keys of `common.workspace`. */
export type WorkspaceAccount =
  | { kind: 'user'; name: string; handle: string }
  | {
      kind: 'guest';
      hint: 'guestLocalHint' | 'guestSharedHint' | 'guestUnsavedHint';
      signIn: { href: '/login' | '/register'; label: 'signInToSync' | 'saveGuestAccount' };
    };

interface SessionUser {
  name: string;
  username?: string;
  isAnonymous?: boolean;
}

/**
 * An anonymous user is a guest whose data the server keeps: registering turns it into an account.
 * Without one the CVs are in this browser, and on a shared computer only until the tab closes.
 */
export function workspaceAccount(user: SessionUser | null, isSharedPc: boolean): WorkspaceAccount {
  if (user && !user.isAnonymous) {
    return {
      kind: 'user',
      name: user.name.trim() || user.username || 'user',
      handle: `@${user.username || 'user'}`,
    };
  }
  if (user) {
    return {
      kind: 'guest',
      hint: 'guestUnsavedHint',
      signIn: { href: '/register', label: 'saveGuestAccount' },
    };
  }
  return {
    kind: 'guest',
    hint: isSharedPc ? 'guestSharedHint' : 'guestLocalHint',
    signIn: { href: '/login', label: 'signInToSync' },
  };
}
