/**
 * @file history-pager.ts
 * @description The credit history as far as it was read, newest first. Pure, with its request
 * injected; `use-credit-history.ts` connects it to the page.
 */

import type { CreditHistory, CreditHistoryItem } from '../../../contracts/billing.contract.ts';

export interface HistorySnapshot {
  status: 'loading' | 'ready' | 'failed';
  items: CreditHistoryItem[];
  hasMore: boolean;
  isLoadingMore: boolean;
  /** The next page did not come. */
  hasFailed: boolean;
}

export const LOADING_HISTORY: HistorySnapshot = {
  status: 'loading',
  items: [],
  hasMore: false,
  isLoadingMore: false,
  hasFailed: false,
};

export function createHistoryPager(fetchPage: (cursor: string | null) => Promise<CreditHistory>) {
  let snapshot = LOADING_HISTORY;
  let cursor: string | null = null;
  // Grows with every reading from the top; a page asked for before it belongs to an older list.
  let latest = 0;
  const listeners = new Set<() => void>();

  const show = (patch: Partial<HistorySnapshot>) => {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach((listener) => listener());
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /** Reads the newest page. Older pages that follow it without a gap stay. */
    async refresh(): Promise<void> {
      const request = ++latest;
      show({ isLoadingMore: false, ...(snapshot.status === 'failed' ? { status: 'loading' as const } : {}) });
      let page: CreditHistory;
      try {
        page = await fetchPage(null);
      } catch {
        if (request === latest && snapshot.status === 'loading') show({ status: 'failed' });
        return;
      }
      if (request !== latest) return;
      const read = new Set(page.items.map(({ id }) => id));
      const overlap = snapshot.items.findLastIndex(({ id }) => read.has(id));
      const older = overlap < 0 ? [] : snapshot.items.slice(overlap + 1);
      if (older.length === 0) cursor = page.nextCursor;
      show({ status: 'ready', items: [...page.items, ...older], hasMore: cursor !== null, hasFailed: false });
    },

    /** Reads the page after the last one. */
    async more(): Promise<void> {
      if (snapshot.isLoadingMore || cursor === null) return;
      const request = latest;
      show({ isLoadingMore: true, hasFailed: false });
      let page: CreditHistory | null = null;
      try {
        page = await fetchPage(cursor);
      } catch {
        // Said below.
      }
      if (request !== latest) return;
      if (!page) return show({ isLoadingMore: false, hasFailed: true });
      cursor = page.nextCursor;
      show({ items: [...snapshot.items, ...page.items], hasMore: cursor !== null, isLoadingMore: false });
    },
  };
}

export type HistoryPager = ReturnType<typeof createHistoryPager>;
