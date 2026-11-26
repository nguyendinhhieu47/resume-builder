'use client';

import { readClientUserCookie, type ClientUserCookie } from '@/lib/workspace/types';

let cachedCookieStr = '';
let cachedUser: ClientUserCookie | null = null;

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
