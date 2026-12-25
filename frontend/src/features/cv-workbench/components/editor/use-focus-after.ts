'use client';

import { useCallback, useEffect, useRef } from 'react';

type Find = () => HTMLElement | null | undefined;

/**
 * Moves the focus once `value` has changed on the page: to a field that was just added, or away
 * from a button that is gone with what it deleted.
 */
export function useFocusAfter(value: unknown): (find: Find) => void {
  const next = useRef<Find | null>(null);

  useEffect(() => {
    const find = next.current;
    next.current = null;
    find?.()?.focus();
  }, [value]);

  return useCallback((find: Find) => {
    next.current = find;
  }, []);
}
