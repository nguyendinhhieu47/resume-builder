/**
 * @file order-watch.ts
 * @description Asks the server about one order until something final has happened to it. Pure, with
 * the request, the clock and the timer injected; `use-order.ts` connects it to the page.
 */

import type { Order } from '../../../contracts/billing.contract.ts';

const PACE_MS = 4000;
/** Whoever takes longer than this has probably put the payment off. */
const FAST_FOR_MS = 5 * 60_000;
const SLOW_PACE_MS = 15_000;

export interface OrderSnapshot {
  /** `unavailable`: never read so far. A later failure keeps `ready` and sets `isBehind`. */
  status: 'loading' | 'ready' | 'unavailable' | 'not-found' | 'signed-out';
  order: Order | null;
  /** The last request failed, so the order may have changed since. */
  isBehind: boolean;
  isChecking: boolean;
  /** How far the server's clock is ahead of this device's. */
  clockOffsetMs: number;
  /** The server's time when it was last asked or answered; it tells how old the order is. */
  asOf: number;
}

export interface OrderWatchDeps {
  /** `serverNow` is the server's clock when it answered; null when it did not say. */
  fetchOrder: () => Promise<{ order: Order; serverNow: Date | null }>;
  isVisible: () => boolean;
  now: () => number;
  /** Returns the function that takes the timer back. */
  setTimer: (run: () => void, ms: number) => () => void;
}

export const LOADING_ORDER: OrderSnapshot = {
  status: 'loading',
  order: null,
  isBehind: false,
  isChecking: false,
  clockOffsetMs: 0,
  asOf: 0,
};

export function createOrderWatch({ fetchOrder, isVisible, now, setTimer }: OrderWatchDeps) {
  let snapshot = LOADING_ORDER;
  let startedAt = 0;
  // Grows with every start and stop: an answer to an earlier one is not for this page any more.
  let run = 0;
  let isRunning = false;
  let inFlight: Promise<void> | null = null;
  let cancelTimer: (() => void) | null = null;
  const listeners = new Set<() => void>();

  const show = (patch: Partial<OrderSnapshot>) => {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach((listener) => listener());
  };

  const pause = () => {
    cancelTimer?.();
    cancelTimer = null;
  };

  const isOver = () => snapshot.status === 'not-found' || snapshot.status === 'signed-out';

  function planNext() {
    pause();
    const { order, clockOffsetMs } = snapshot;
    const isOpen = order ? order.state === 'waiting' : !isOver();
    if (!isRunning || !isVisible() || !isOpen) return;
    let wait = now() - startedAt < FAST_FOR_MS ? PACE_MS : SLOW_PACE_MS;
    // The server's clock is known to the second, so a second later it has expired there too.
    const left = order ? Date.parse(order.expiresAt) - (now() + clockOffsetMs) : 0;
    if (left > 0) wait = Math.min(wait, left + 1000);
    cancelTimer = setTimer(() => {
      cancelTimer = null;
      void check();
    }, wait);
  }

  function check(): Promise<void> {
    if (inFlight) return inFlight;
    if (!isRunning) return Promise.resolve();
    pause();
    const time = (offsetMs = snapshot.clockOffsetMs) => ({ asOf: now() + offsetMs });
    show({ isChecking: true, ...time() });
    const mine = run;
    const request = fetchOrder().then(
      ({ order, serverNow }) => {
        if (mine !== run) return;
        const clockOffsetMs = serverNow ? serverNow.getTime() - now() : snapshot.clockOffsetMs;
        show({ status: 'ready', order, isBehind: false, clockOffsetMs, ...time(clockOffsetMs) });
      },
      (error: { status?: number } | null) => {
        if (mine !== run) return;
        if (error?.status === 404) show({ status: 'not-found', order: null, isBehind: false });
        else if (error?.status === 401) show({ status: 'signed-out', order: null, isBehind: false });
        else show({ status: snapshot.order ? 'ready' : 'unavailable', isBehind: true, ...time() });
      },
    );
    const done = request.then(() => {
      if (mine !== run) return;
      inFlight = null;
      show({ isChecking: false });
      planNext();
    });
    inFlight = done;
    return done;
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Begins to ask. Returns the function that ends it. */
    start(): () => void {
      isRunning = true;
      startedAt = now();
      void check();
      return () => {
        isRunning = false;
        run++;
        inFlight = null;
        pause();
      };
    },
    /** Asks now, also about an order that is not waited for any more. */
    check,
    /** The page is hidden: an answer on its way is still shown. */
    pause,
    /** The person came back to the page. Money can also arrive late, or a second time. */
    resume() {
      if (!isOver()) void check();
    },
  };
}
