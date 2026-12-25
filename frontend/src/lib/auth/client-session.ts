'use client';

import { readClientUserCookie, type ClientUserCookie } from '@/lib/workspace/types';

export type AuthBroadcastEvent = 'logout' | 'login' | 'guest-reset';

const AUTH_CHANNEL_NAME = 'ezcv_auth';
const AUTH_SYNC_PULSE_KEY = 'ezcv_auth_sync_pulse';
/** The listener of this page hears the channel too: by this it knows its own news. */
const PAGE_ID = `${Date.now()}-${Math.random()}`;

let cachedCookieStr = '';
let cachedUser: ClientUserCookie | null = null;

export function broadcastAuthEvent(kind: AuthBroadcastEvent): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new Event('ezcv:session-changed'));
  } catch {
    // Ignore event dispatch errors
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      channel.postMessage({ kind, ts: Date.now(), from: PAGE_ID });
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

/** What other tabs did. */
export function subscribeAuthBroadcast(
  callback: (kind: AuthBroadcastEvent) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      channel.onmessage = (event: MessageEvent<{ kind?: AuthBroadcastEvent; from?: string }>) => {
        if (event.data?.from === PAGE_ID) return;
        const kind = event.data?.kind;
        if (kind === 'logout' || kind === 'login' || kind === 'guest-reset') {
          callback(kind);
        }
      };
    }
  } catch {
    channel = null;
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key !== AUTH_SYNC_PULSE_KEY || !e.newValue) return;
    const kind = e.newValue.split(':')[0] as AuthBroadcastEvent;
    if (kind === 'logout' || kind === 'login' || kind === 'guest-reset') {
      callback(kind);
    }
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
