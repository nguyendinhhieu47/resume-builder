/**
 * @file use-credit-history.ts
 * @description The credit history of the signed-in person.
 */

'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { CreditHistorySchema } from '@/contracts/billing.contract';
import { apiClient } from '@/lib/api-client';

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
  const pager = useMemo(() => createHistoryPager(fetchPage), []);
  const snapshot = useSyncExternalStore(pager.subscribe, pager.getSnapshot, () => LOADING_HISTORY);

  useEffect(() => {
    if (status !== 'loading') void pager.refresh();
  }, [pager, status, overview]);

  return useMemo(() => ({ ...snapshot, refresh: pager.refresh, more: pager.more }), [snapshot, pager]);
}
