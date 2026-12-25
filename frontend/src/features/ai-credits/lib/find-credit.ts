import { CreditHistorySchema } from '@/contracts/billing.contract';
import { apiClient } from '@/lib/api-client';
import { serverTime } from '@/lib/server-time';

import { checkCredit } from './credit-check';

const fetchHistory = async (onResponse?: (response: Response) => void) =>
  (await apiClient('/billing/history', { schema: CreditHistorySchema, cache: 'no-store', onResponse })).items;

/** What the server wrote down about the credit of a chat answer that ended early. */
export const findChatCredit = (openedAt: Date | null, hasContent: boolean) =>
  checkCredit({ feature: 'chat', openedAt, hasContent, fetchHistory: () => fetchHistory() });

/**
 * The same for a request that ended just now without any word about its credit. `startedAt` is of
 * this browser's clock; the answer with the history says how far that is from the server's.
 */
export function findLostCredit(feature: 'chat' | 'assist' | 'review', startedAt: number) {
  let openedAt: Date | null = null;
  return checkCredit({
    feature,
    openedAt: () => openedAt,
    lastsMs: Date.now() - startedAt,
    hasContent: false,
    fetchHistory: () =>
      fetchHistory((response) => {
        const now = serverTime(response);
        openedAt = now && new Date(now.getTime() - (Date.now() - startedAt));
      }),
  });
}
