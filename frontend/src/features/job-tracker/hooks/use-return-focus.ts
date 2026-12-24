'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';

/** Longer than a sheet takes to slide out; until then it holds focus. */
const AFTER_CLOSE_MS = 300;

/**
 * For when what had focus goes away (details that close, a card that is deleted): puts focus on
 * the card or row of an application, or else on the content, unless focus is somewhere by then.
 */
export function useReturnFocus(content: RefObject<HTMLElement | null>) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return useCallback(
    (applicationId: string | null) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const active = document.activeElement;
        if (active && active !== document.body) return;
        const card = applicationId
          ? content.current?.querySelector<HTMLElement>(`[data-open-application="${CSS.escape(applicationId)}"]`)
          : null;
        (card ?? content.current)?.focus({ preventScroll: true });
      }, AFTER_CLOSE_MS);
    },
    [content],
  );
}
