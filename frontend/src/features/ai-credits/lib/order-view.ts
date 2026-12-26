/**
 * @file order-view.ts
 * @description What an order means for its buyer. The state is the server's; this only chooses what
 * to say and whether the payment details still belong on the page.
 */

import type { Order } from '../../../contracts/billing.contract.ts';

/** Money counts for longer, but somebody who starts to pay this late should see today's prices. */
const PAYABLE_AFTER_EXPIRY_MS = 24 * 3_600_000;

/**
 * - `expired`: the page has stopped waiting, the money still counts. `old`: long ago.
 * - `short`: too little came. `shortUnclear`: enough came, but not in a way that pays for the pack.
 * - `paidElsewhere`: paid, and the credits went to another account. `refunded`: all of it was paid back.
 */
export type OrderKind =
  | 'waiting' | 'expired' | 'old' | 'short' | 'shortUnclear' | 'paid' | 'paidElsewhere' | 'refunded';

export interface OrderView {
  kind: OrderKind;
  canPay: boolean;
  /** What this buyer got for money that was not paid back. */
  credits: number;
  /** What came beyond the price of the packs that were credited. */
  excessVnd: number;
}

function kindOf(order: Order, credits: number, now: number): OrderKind {
  if (order.refundedVnd > 0 && order.receivedVnd === 0 && credits === 0) return 'refunded';
  const isOld = now >= Date.parse(order.expiresAt) + PAYABLE_AFTER_EXPIRY_MS;
  switch (order.state) {
    case 'waiting':
    case 'expired':
      return isOld ? 'old' : order.state;
    case 'short':
      return order.missingVnd > 0 ? 'short' : 'shortUnclear';
    case 'paid':
      if (credits > 0) return 'paid';
      return order.refundedVnd > 0 ? 'shortUnclear' : 'paidElsewhere';
  }
}

/** Nothing more is expected to happen. */
export const isFinal = (kind: OrderKind): boolean => kind === 'paid' || kind === 'paidElsewhere' || kind === 'refunded';

/** `now` is the server's time. */
export function orderView(order: Order, now: number): OrderView {
  const credits = order.creditsGranted - order.creditsRefunded;
  const kind = kindOf(order, credits, now);
  const packs = Math.ceil(credits / order.credits);
  return {
    kind,
    canPay: (kind === 'waiting' || kind === 'expired') && order.bank !== null,
    credits,
    excessVnd: kind === 'paid' ? Math.max(order.receivedVnd - packs * order.priceVnd, 0) : 0,
  };
}

/** How long the server waits for the money. */
const WAIT_SECONDS = 30 * 60;

/** Never more than the whole wait: the server's time is known to a second only. */
export function secondsLeft(until: string, now: number): number {
  return Math.min(Math.max(Math.ceil((Date.parse(until) - now) / 1000), 0), WAIT_SECONDS);
}

/** 1752 is "29:12". */
export function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
