'use client';

import { z } from 'zod';

import { GuestSummarySchema } from '@/contracts/auth.contract';
import { apiClient, refreshClientSession } from '@/lib/api-client';
import { getClientSessionSnapshot } from '@/lib/auth/client-session';
import { countGuestWork, type GuestOnServer, type GuestWork } from '@/lib/workspace/guest-work';

import { createGuestSummaryLoader } from '../lib/guest-summary';

const TIMEOUT_MS = 3000;
const options = { cache: 'no-store', timeoutMs: TIMEOUT_MS } as const;

const GuestDocumentsSchema = z.object({
  items: z.array(z.object({ docType: z.enum(['resume', 'cover_letter']), slug: z.string() })),
});

const loadGuestOnServer = createGuestSummaryLoader<Omit<GuestOnServer, 'id'>>({
  timeoutMs: TIMEOUT_MS,
  fetchSummary: async () => {
    const summary = await apiClient('/auth/guest/summary', { schema: GuestSummarySchema, ...options });
    // The summary counts CVs and letters together.
    const { items } = await apiClient('/documents?view=summary', {
      schema: GuestDocumentsSchema,
      duringSignIn: true,
      ...options,
    });
    return { documents: items, applications: summary.applicationsCount };
  },
  refresh: refreshClientSession,
});

/** With a guest session what the server has too; without one what this browser holds. */
export async function loadGuestWork(): Promise<GuestWork | 'failed'> {
  const guest = getClientSessionSnapshot();
  if (!guest?.isAnonymous) return countGuestWork(null);
  const server = await loadGuestOnServer();
  if (!hasGuestSession()) return countGuestWork(null);
  return server === 'failed' ? 'failed' : countGuestWork({ id: guest.id, ...server });
}

/** A refused refresh clears the cookies, and with them the way to the guest's work. */
export function hasGuestSession(): boolean {
  return Boolean(getClientSessionSnapshot()?.isAnonymous);
}
