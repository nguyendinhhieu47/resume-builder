/**
 * @file account-watch.ts
 * @description When the shared account is read again, for however many components show it. Pure,
 * with the listening injected; `use-account.ts` connects it to the browser.
 */

import type { createAccountStore } from './account-store.ts';
import { emailState } from './email-confirmation.ts';
import { sharedSubscription } from './shared-subscription.ts';

export interface AccountListeners {
  /** The person came back to the page. */
  onReturn: () => void;
  /** Another tab changed something about the account. */
  onChange: () => void;
  /** Who is signed in may have changed. */
  onSessionChange: () => void;
}

/**
 * Returns `watch`, called by each component on mount and undone on unmount. One that only hints at
 * the account's state (`isCachedEnough`) takes what was read while somebody kept listening.
 */
export function createAccountWatch(
  store: ReturnType<typeof createAccountStore>,
  listen: (listeners: AccountListeners) => () => void,
) {
  // Components that show the account itself, which must be as the server has it.
  let fullReaders = 0;

  const subscribe = sharedSubscription(() => {
    store.setWatched(true);
    const stop = listen({
      onReturn: () => {
        // With only hints on screen and nothing to confirm, no answer would change them.
        if (fullReaders === 0 && emailState(store.getSnapshot()) === 'settled') return;
        void store.load();
      },
      onChange: () => void store.reload(),
      onSessionChange: () => void store.sync(),
    });
    return () => {
      stop();
      store.setWatched(false);
    };
  });

  return (isCachedEnough: boolean): (() => void) => {
    void (isCachedEnough ? store.sync() : store.load());
    if (!isCachedEnough) fullReaders++;
    const leave = subscribe();
    return () => {
      if (!isCachedEnough) fullReaders--;
      leave();
    };
  };
}
