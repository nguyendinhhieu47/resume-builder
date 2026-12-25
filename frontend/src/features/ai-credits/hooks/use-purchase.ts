/**
 * @file use-purchase.ts
 * @description Buying a pack from a page that shows them.
 */

'use client';

import { useMemo, useState, useSyncExternalStore, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { OrderSchema } from '@/contracts/billing.contract';
import { apiClient } from '@/lib/api-client';

import { currentUserId } from '../lib/credits';
import { createPurchase, type PurchasePlace, type PurchaseSnapshot } from '../lib/purchase';
import { reloadShop } from './use-shop';

export interface PurchaseState {
  /** The pack that was pressed, until the next page is there. */
  busyPack: string | null;
  problem: PurchaseSnapshot['problem'];
  buy: (pack: string, place: PurchasePlace) => void;
}

export function usePurchase(): PurchaseState {
  const router = useRouter();
  const [isLeaving, startLeaving] = useTransition();
  const [pressed, setPressed] = useState<string | null>(null);

  const purchase = useMemo(
    () =>
      createPurchase({
        isRegistered: () => currentUserId() !== null,
        openOrder: (pack) => apiClient('/billing/orders', { method: 'POST', body: { pack }, schema: OrderSchema }),
        go: (path) => startLeaving(() => router.push(path)),
        onOutdated: () => void reloadShop(),
      }),
    [router],
  );
  const { pending, problem } = useSyncExternalStore(purchase.subscribe, purchase.getSnapshot, purchase.getSnapshot);

  return {
    busyPack: pending ?? (isLeaving ? pressed : null),
    problem,
    buy(pack, place) {
      if (isLeaving) return;
      setPressed(pack);
      void purchase.buy(pack, place);
    },
  };
}
