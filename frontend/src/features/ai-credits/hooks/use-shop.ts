/**
 * @file use-shop.ts
 * @description The packs for sale, one reading for the whole page. Needs no session.
 */

'use client';

import { useEffect, useSyncExternalStore } from 'react';

import { ShopSchema } from '@/contracts/billing.contract';
import { apiClient } from '@/lib/api-client';

import { LOADING_SHOP, createShopStore, type ShopSnapshot } from '../lib/shop';

const store = createShopStore(() => apiClient('/billing/packs', { schema: ShopSchema, cache: 'no-store' }));

export const reloadShop = store.load;

export function useShop(): ShopSnapshot {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, () => LOADING_SHOP);
  useEffect(() => void store.load(), []);
  return snapshot;
}
