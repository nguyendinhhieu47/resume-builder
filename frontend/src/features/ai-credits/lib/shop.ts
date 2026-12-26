/**
 * @file shop.ts
 * @description What is for sale and whether it can be bought now, as the server says. Pure, with
 * its request injected; `use-shop.ts` connects it to the page.
 */

import type { Donation, Shop } from '../../../contracts/billing.contract.ts';

/**
 * - `off`: this server has no EzCV AI.
 * - `unlimited`: it is there and counts nothing.
 * - `soon`: selling is not set up. `paused`: it goes on by itself at `resumesAt`.
 */
export type ShopMode = 'off' | 'unlimited' | 'soon' | 'paused' | 'open';

export function shopMode({ configured, unlimited, selling, resumesAt }: Shop): ShopMode {
  if (!configured) return 'off';
  if (unlimited) return 'unlimited';
  if (selling) return 'open';
  return resumesAt ? 'paused' : 'soon';
}

/** The board says that nothing can be bought because of the owner, so only while that is so. */
export function donationToShow(shop: Shop): Donation | null {
  return ['off', 'soon'].includes(shopMode(shop)) ? shop.donation : null;
}

export interface ShopSnapshot {
  status: 'loading' | 'ready' | 'failed';
  shop: Shop | null;
}

export const LOADING_SHOP: ShopSnapshot = { status: 'loading', shop: null };

export function createShopStore(fetchShop: () => Promise<Shop>) {
  let snapshot = LOADING_SHOP;
  let inFlight: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  const show = (next: ShopSnapshot) => {
    snapshot = next;
    listeners.forEach((listener) => listener());
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Reads it, or joins the reading on its way. What was read before stays if this one fails. */
    load(): Promise<void> {
      if (inFlight) return inFlight;
      if (snapshot.status === 'failed') show(LOADING_SHOP);
      inFlight = fetchShop()
        .then(
          (shop) => show({ status: 'ready', shop }),
          () => {
            if (!snapshot.shop) show({ status: 'failed', shop: null });
          },
        )
        .finally(() => {
          inFlight = null;
        });
      return inFlight;
    },
  };
}
