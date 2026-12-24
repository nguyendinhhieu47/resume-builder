'use client';

import { useLayoutEffect, type RefObject } from 'react';

/** Space kept under the element, in CSS px. */
const GAP = 24;

/**
 * Keeps a sticky element no taller than the window below it: before it sticks, while the page's
 * header is still above it, that is less than afterwards. What is pinned to its bottom stays in view.
 */
export function useFitViewport(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const stickyTop = parseFloat(getComputedStyle(element).top) || 0;
    const fit = () => {
      // Above its sticky line only at the end of the page, where it is pushed up.
      const top = Math.max(element.getBoundingClientRect().top, stickyTop);
      element.style.maxHeight = `${Math.max(window.innerHeight - top - GAP, 320)}px`;
    };
    fit();
    window.addEventListener('scroll', fit, { passive: true });
    window.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('scroll', fit);
      window.removeEventListener('resize', fit);
    };
  }, [ref]);
}
