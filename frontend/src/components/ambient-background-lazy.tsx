'use client';

import { useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';

const AmbientBackground = dynamic(
  () => import('./ghost-fibers').then((m) => m.AmbientBackground),
  { ssr: false },
);

const subscribe = () => () => {};

/**
 * Defers the WebGL GhostFibers bundle until after hydration so it stays out of
 * the first-load JS of every route. The server snapshot is `false`, so the
 * dynamic chunk is not even preloaded by the SSR HTML.
 */
export function AmbientBackgroundLazy() {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  return hydrated ? <AmbientBackground /> : null;
}
