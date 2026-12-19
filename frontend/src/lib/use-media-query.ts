/**
 * @file use-media-query.ts
 * @description Shared responsive breakpoint and a hydration-safe media query hook.
 */

'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * Below this width the app switches to its single-pane, touch-first layouts
 * (phones and portrait tablets). Keep in sync with the `899px` media queries in CSS.
 */
export const COMPACT_LAYOUT_QUERY = '(max-width: 899px)';

export function matchesMediaQuery(query: string): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query).matches
    : false;
}

/** Live result of a CSS media query; `false` during server render and hydration. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return () => {};
      }
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [query]
  );
  return useSyncExternalStore(
    subscribe,
    () => matchesMediaQuery(query),
    () => false
  );
}

/** True on phones and portrait tablets (see {@link COMPACT_LAYOUT_QUERY}). */
export function useIsCompactLayout(): boolean {
  return useMediaQuery(COMPACT_LAYOUT_QUERY);
}
