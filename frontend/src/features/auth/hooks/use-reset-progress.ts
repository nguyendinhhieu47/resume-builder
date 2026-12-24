'use client';

import { useSyncExternalStore } from 'react';

import { createResetProgressStore, EMPTY_PROGRESS, type ResetProgress } from '../lib/reset-progress';

const store = createResetProgressStore({ storage: () => window.sessionStorage, now: Date.now });

export const writeResetProgress = store.write;
export const forgetResetProgress = store.forget;
export const carryResetEmail = store.carry;

/** How far this tab's forgotten-password request has come. */
export function useResetProgress(): ResetProgress {
  return useSyncExternalStore(store.subscribe, store.read, () => EMPTY_PROGRESS);
}
