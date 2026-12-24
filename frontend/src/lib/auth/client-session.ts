'use client';

import { readClientUserCookie, type ClientUserCookie } from '@/lib/workspace/types';

export type AuthBroadcastEvent = 'logout' | 'login' | 'guest-reset';

/** The account itself changed (email confirmed, name saved), not who is signed in. */
const ACCOUNT_CHANGED = 'account-changed';

const SESSION_KINDS: readonly AuthBroadcastEvent[] = ['logout', 'login', 'guest-reset'];

const AUTH_CHANNEL_NAME = 'ezcv_auth';
const AUTH_SYNC_PULSE_KEY = 'ezcv_auth_sync_pulse';

let cachedCookieStr = '';
let cachedUser: ClientUserCookie | null = null;

export function broadcastAuthEvent(kind: AuthBroadcastEvent): void {
  broadcast(kind);
}

/** Tells every tab to read the account again. `subscribeAuthBroadcast` does not hear it. */
export function broadcastAccountChange(): void {
  broadcast(ACCOUNT_CHANGED);
}

function broadcast(kind: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new Event('ezcv:session-changed'));
  } catch {
    // Ignore event dispatch errors
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      channel.postMessage({ kind, ts: Date.now() });
      channel.close();
    }
  } catch {
    // Fallback handled below
  }
  try {
    window.localStorage.setItem(AUTH_SYNC_PULSE_KEY, `${kind}:${Date.now()}`);
    window.localStorage.removeItem(AUTH_SYNC_PULSE_KEY);
  } catch {
    // Ignore storage errors
  }
}

/** Hears who signs in and out. Listeners clear local data on these, so nothing else gets here. */
export function subscribeAuthBroadcast(
  callback: (kind: AuthBroadcastEvent) => void
): () => void {
  return subscribeBroadcast((kind) => {
    if ((SESSION_KINDS as readonly string[]).includes(kind)) callback(kind as AuthBroadcastEvent);
  });
}

/** Hears every change to the session or the account, for reading the account again. */
export function subscribeAccountBroadcast(callback: () => void): () => void {
  return subscribeBroadcast(callback);
}

function subscribeBroadcast(callback: (kind: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      channel.onmessage = (event: MessageEvent<{ kind?: string }>) => {
        const kind = event.data?.kind;
        if (kind) callback(kind);
      };
    }
  } catch {
    channel = null;
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key !== AUTH_SYNC_PULSE_KEY || !e.newValue) return;
    callback(e.newValue.split(':')[0]);
  };
  window.addEventListener('storage', onStorage);

  return () => {
    window.removeEventListener('storage', onStorage);
    try {
      channel?.close();
    } catch {
      // Ignore close errors
    }
  };
}

export function subscribeClientSession(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener('ezcv:session-changed', handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener('ezcv:session-changed', handler);
    window.removeEventListener('storage', handler);
  };
}

export function getClientSessionSnapshot(): ClientUserCookie | null {
  if (typeof document === 'undefined') return null;
  const raw = document.cookie;
  if (raw !== cachedCookieStr) {
    cachedCookieStr = raw;
    cachedUser = readClientUserCookie();
  }
  return cachedUser;
}

export function getServerSessionSnapshot(): ClientUserCookie | null {
  return null;
}
