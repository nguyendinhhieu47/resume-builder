'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * Tells an action that finishes late whether the person is still on its page. Its effects on the
 * account must happen anyway; moving the person on must not once they have gone elsewhere.
 * `leave` is for links away from the page, which stays mounted until the next one has loaded.
 */
export function useIsOnPage(): { isOnPage: () => boolean; leave: () => void } {
  const isHere = useRef(false);

  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);

  const isOnPage = useCallback(() => isHere.current, []);
  const leave = useCallback(() => {
    isHere.current = false;
  }, []);
  return { isOnPage, leave };
}
