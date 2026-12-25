/**
 * @file use-order.ts
 * @description One order of the signed-in person, kept up to date while the page is looked at.
 */

'use client';

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';

import { OrderSchema } from '@/contracts/billing.contract';
import { apiClient } from '@/lib/api-client';
import { subscribeClientSession } from '@/lib/auth/client-session';
import { serverTime } from '@/lib/server-time';

import { currentUserId, refreshCredits } from '../lib/credits';
import { LOADING_ORDER, createOrderWatch, type OrderSnapshot } from '../lib/order-watch';

const isVisible = () => document.visibilityState === 'visible';

async function fetchOrder(id: string) {
  let serverNow: Date | null = null;
  const order = await apiClient(`/billing/orders/${encodeURIComponent(id)}`, {
    schema: OrderSchema,
    cache: 'no-store',
    onResponse: (response) => {
      serverNow = serverTime(response);
    },
  });
  return { order, serverNow };
}

export function useOrder(id: string): OrderSnapshot & { check: () => Promise<void> } {
  // Undefined while the page starts: nobody knows yet who is here.
  const userId = useSyncExternalStore<string | null | undefined>(subscribeClientSession, currentUserId, () => undefined);

  // Another person's page starts afresh.
  const watch = useMemo(
    () =>
      createOrderWatch({
        fetchOrder: () => fetchOrder(id),
        isVisible,
        now: Date.now,
        setTimer: (run, ms) => {
          const timer = setTimeout(run, ms);
          return () => clearTimeout(timer);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
    [id, userId],
  );
  const snapshot = useSyncExternalStore(watch.subscribe, watch.getSnapshot, () => LOADING_ORDER);

  useEffect(() => {
    if (!userId) return;
    const stop = watch.start();
    const onVisibility = () => (isVisible() ? watch.resume() : watch.pause());
    window.addEventListener('focus', watch.resume);
    window.addEventListener('online', watch.resume);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      window.removeEventListener('focus', watch.resume);
      window.removeEventListener('online', watch.resume);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [watch, userId]);

  // Also when a second payment arrives or one is paid back. The other tabs follow.
  const granted = snapshot.order?.state === 'paid' ? snapshot.order.creditsGranted : 0;
  const refunded = snapshot.order?.creditsRefunded ?? 0;
  useEffect(() => {
    if (granted > 0) void refreshCredits();
  }, [granted, refunded]);

  const check = useCallback(() => watch.check(), [watch]);
  return { ...(userId === null ? { ...LOADING_ORDER, status: 'signed-out' as const } : snapshot), check };
}
