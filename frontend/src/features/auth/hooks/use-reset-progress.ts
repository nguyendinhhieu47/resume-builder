'use client';

import { useSyncExternalStore } from 'react';

import {
  EMPTY_PROGRESS,
  parseProgress,
  startWithEmail,
  type ResetProgress,
} from '../lib/reset-progress';

const STORAGE_KEY = 'ezcv_password_reset';
const listeners = new Set<() => void>();

// What was read last: the same object while nothing changes, and all there is without storage.
let current: ResetProgress | null = null;

function read(): ResetProgress {
  if (!current) {
    let raw: string | null = null;
    try {
      raw = window.sessionStorage.getItem(STORAGE_KEY);
    } catch {
      // Storage is blocked: the steps still work, only a reload starts over.
    }
    current = parseProgress(raw, Date.now());
  }
  return current;
}

export function writeResetProgress(next: ResetProgress): void {
  current = next;
  try {
    if (next.email) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // As above.
  }
  listeners.forEach((listener) => listener());
}

/** Drops what is stored, while the page still shows its last step on the way to signing in. */
export function forgetResetProgress(): void {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored either.
  }
}

/** Takes the address typed on another form along to the forgotten-password page. */
export function carryResetEmail(typed: string): void {
  // Read again: the page may have been open for longer than a code lives.
  current = null;
  writeResetProgress(startWithEmail(read(), typed));
}

function subscribe(listener: () => void): () => void {
  // A page opened later in this tab judges anew whether the code can still work.
  if (listeners.size === 0) current = null;
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** How far this tab's forgotten-password request has come. */
export function useResetProgress(): ResetProgress {
  return useSyncExternalStore(subscribe, read, () => EMPTY_PROGRESS);
}
