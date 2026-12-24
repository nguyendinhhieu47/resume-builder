'use client';

import { GuestSummarySchema, type GuestSummary } from '@/contracts/auth.contract';
import { apiClient } from '@/lib/api-client';
import { getClientSessionSnapshot } from '@/lib/auth/client-session';

import { createGuestSummaryLoader } from '../lib/guest-summary';

const TIMEOUT_MS = 3000;

export const loadGuestSummary = createGuestSummaryLoader({
  timeoutMs: TIMEOUT_MS,
  fetchSummary: () =>
    apiClient<GuestSummary>('/auth/guest/summary', {
      schema: GuestSummarySchema,
      cache: 'no-store',
      timeoutMs: TIMEOUT_MS,
    }),
  refresh: () =>
    fetch('/api/auth/refresh', { method: 'POST', credentials: 'include', cache: 'no-store' }),
});

/** A refused refresh clears the cookies, and with them the way to the guest's work. */
export function hasGuestSessionEnded(): boolean {
  return !getClientSessionSnapshot()?.isAnonymous;
}
