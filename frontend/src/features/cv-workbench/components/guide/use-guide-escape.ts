'use client';

import { useEffect, useEffectEvent } from 'react';

import { isEscapeForGuide } from '../../lib/guide-flow';

/** Calls `onEscape` when Esc is pressed anywhere on the page and nothing else has used it. */
export function useGuideEscape(onEscape: () => void) {
  const closeOnEscape = useEffectEvent((event: KeyboardEvent) => {
    if (isEscapeForGuide(event)) onEscape();
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const handleKeyDown = (event: KeyboardEvent) => {
      // After everybody else, such as a drag that began later and listens here as well.
      if (event.key === 'Escape') timer = setTimeout(() => closeOnEscape(event));
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);
}
