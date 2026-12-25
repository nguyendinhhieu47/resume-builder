/**
 * @file purchase.ts
 * @description The press on "Buy": opens an order, or leads to what is missing first and back to the
 * same pack. Pure, with the request and the navigation injected.
 */

import { loginPath, registerPath, verifyEmailPath } from '../../../lib/redirect.ts';
import { CREDITS_PATH, orderPath, shopPath, type ShopPage } from './shop-paths.ts';

export type PurchaseProblemKey =
  | 'tooManyOrders'
  | 'tooManyOrdersToday'
  | 'salesPaused'
  | 'salesClosed'
  | 'packUnknown'
  | 'registrationRequired'
  | 'emailNotVerified'
  | 'sessionEnded'
  | 'tooFast'
  | 'offline'
  | 'general';

export interface PurchaseProblem {
  key: PurchaseProblemKey;
  /** When it ends by itself, for the message's `{time}`. */
  time: string | null;
}

export interface PurchaseSnapshot {
  /** The pack whose order is being opened. */
  pending: string | null;
  /** `path` is the page that helps, which leads back to this pack. */
  problem: (PurchaseProblem & { pack: string; path: string | null }) | null;
}

/** Where the press happened, and where the person had come from. */
export interface PurchasePlace {
  page: ShopPage;
  from: string | null;
}

export interface PurchaseDeps {
  isRegistered: () => boolean;
  openOrder: (pack: string) => Promise<{ id: string }>;
  go: (path: string) => void;
  /** The packs on the page are not what the server sells now. */
  onOutdated: () => void;
}

const KEYS: Record<string, PurchaseProblemKey> = {
  PACK_UNKNOWN: 'packUnknown',
  REGISTRATION_REQUIRED: 'registrationRequired',
  EMAIL_NOT_VERIFIED: 'emailNotVerified',
  RATE_LIMITED: 'tooFast',
};

/** Reads errors by shape, so an `ApiError` fits; one without a status means that no whole answer came. */
export function purchaseProblem(error: unknown): PurchaseProblem {
  const { status, name, code = '', meta } = (error ?? {}) as {
    status?: number;
    name?: string;
    code?: string;
    meta?: Record<string, unknown>;
  };
  if (typeof status !== 'number') return { key: name === 'TypeError' ? 'offline' : 'general', time: null };
  if (status === 401) return { key: 'sessionEnded', time: null };
  const resumesAt = meta?.resumesAt;
  const time = typeof resumesAt === 'string' && !Number.isNaN(Date.parse(resumesAt)) ? resumesAt : null;
  if (code === 'TOO_MANY_ORDERS') return { key: time ? 'tooManyOrders' : 'tooManyOrdersToday', time };
  if (code === 'SALES_CLOSED') return { key: time ? 'salesPaused' : 'salesClosed', time };
  return { key: KEYS[code] ?? 'general', time: null };
}

const HELP: Partial<Record<PurchaseProblemKey, (redirectTo: string) => string>> = {
  registrationRequired: registerPath,
  emailNotVerified: verifyEmailPath,
  sessionEnded: loginPath,
};

const IDLE: PurchaseSnapshot = { pending: null, problem: null };

export function createPurchase({ isRegistered, openOrder, go, onOutdated }: PurchaseDeps) {
  // Read and set at once: rendered state alone would let a second press through.
  let snapshot = IDLE;
  const listeners = new Set<() => void>();

  const show = (next: PurchaseSnapshot) => {
    snapshot = next;
    listeners.forEach((listener) => listener());
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async buy(pack: string, { page, from }: PurchasePlace): Promise<void> {
      if (snapshot.pending) return;
      const here = shopPath(page, { pack, from });
      if (!isRegistered()) return go(registerPath(here));

      show({ pending: pack, problem: null });
      try {
        const { id } = await openOrder(pack);
        go(orderPath(id, from ?? (page === CREDITS_PATH ? CREDITS_PATH : null)));
        show(IDLE);
      } catch (error) {
        const problem = purchaseProblem(error);
        const path = HELP[problem.key]?.(here) ?? null;
        show({ pending: null, problem: { ...problem, pack, path } });
        if (problem.key === 'registrationRequired' || problem.key === 'emailNotVerified') go(path as string);
        if (['salesPaused', 'salesClosed', 'packUnknown'].includes(problem.key)) onOutdated();
      }
    },
  };
}

export type Purchase = ReturnType<typeof createPurchase>;
