'use client';

import { useSyncExternalStore } from 'react';
import {
  getClientSessionSnapshot,
  getServerSessionSnapshot,
  subscribeClientSession,
} from '@/lib/auth/client-session';

/** Who is signed in; follows sign-in and sign-out, in this tab and others. */
export function useSessionUser() {
  return useSyncExternalStore(
    subscribeClientSession,
    getClientSessionSnapshot,
    getServerSessionSnapshot
  );
}
