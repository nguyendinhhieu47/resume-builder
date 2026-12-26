'use client';

import { useSyncExternalStore } from 'react';

import { readResetToken } from '../lib/reset-link';

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // The link of another email, opened in this tab.
  window.addEventListener('hashchange', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('hashchange', listener);
  };
}

/** The token of the reset email this page was opened from, or null. */
export function useResetToken(): string | null {
  return useSyncExternalStore(subscribe, () => readResetToken(window.location.hash), () => null);
}

/** Takes the token out of the address; the page goes back to its first step. */
export function forgetResetToken(): void {
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  listeners.forEach((listener) => listener());
}
