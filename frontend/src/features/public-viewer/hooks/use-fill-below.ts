'use client';

import { useCallback } from 'react';

/**
 * A ref that records how far down the page its element starts (`--viewer-top`), so the viewer can
 * fill the rest of the screen without knowing how tall the site header is.
 */
export function useFillBelow() {
  return useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const measure = () => {
      const top = Math.round(element.getBoundingClientRect().top + window.scrollY);
      element.style.setProperty('--viewer-top', `${top}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);
}
