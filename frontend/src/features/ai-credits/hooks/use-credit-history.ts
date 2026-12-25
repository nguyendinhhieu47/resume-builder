/**
 * @file use-credit-history.ts
 * @description The credit history of the signed-in person.
 */

'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { CreditHistorySchema } from '@/contracts/billing.contract';
import { apiClient } from '@/lib/api-client';
import { subscribeClientSession } from '@/lib/auth/client-session';

import { currentUserId } from '../lib/credits';
import { LOADING_HISTORY, createHistoryPager, type HistoryPager, type HistorySnapshot } from '../lib/history-pager';
import type { Credits } from './use-credits';

const fetchPage = (cursor: string | null) =>
  apiClient(`/billing/history${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, {
    schema: CreditHistorySchema,
    cache: 'no-store',
  });

export interface CreditHistoryState extends HistorySnapshot, Pick<HistoryPager, 'refresh' | 'more'> {}

/** Read after the balance, whose reading gives the free credits, and again with each later one. */
export function useCreditHistory({ status, overview }: Pick<Credits, 'status' | 'overview'>): CreditHistoryState {
  const userId = useSyncExternalStore<string | null | undefined>(subscribeClientSession, currentUserId, () => undefined);
  // Another person's page starts afresh, also while the first page of the one before is on its way.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  const pager = useMemo(() => createHistoryPager(fetchPage), [userId]);
  const snapshot = useSyncExternalStore(pager.subscribe, pager.getSnapshot, () => LOADING_HISTORY);

  useEffect(() => {
    if (userId && status !== 'loading') void pager.refresh();
  }, [pager, userId, status, overview]);

  return useMemo(() => ({ ...snapshot, refresh: pager.refresh, more: pager.more }), [snapshot, pager]);
}
