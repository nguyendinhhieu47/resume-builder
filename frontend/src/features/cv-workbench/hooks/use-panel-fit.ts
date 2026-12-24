'use client';

import { useLayoutEffect, type RefObject } from 'react';

import { PANEL_GAP, pageScroll } from '../lib/panel-fit';

/** Kept free for the industry field, which appears with the sample CV. */
const NEXT_FIELD = 96;

export interface PanelFitRefs {
  panelRef: RefObject<HTMLElement | null>;
  /** What must be in view before or together with the footer; its offsets count from the panel. */
  choicesRef: RefObject<HTMLElement | null>;
  footerRef: RefObject<HTMLElement | null>;
  openerRef: RefObject<HTMLElement | null>;
}

/**
 * Keeps a sticky panel no taller than the window below it: before it sticks, while the page's
 * header is still above it, that is less than afterwards. Where the choices and the footer do not
 * fit together it gets `data-cramped`: then it scrolls as a whole, with the footer at its end.
 * On opening, the page scrolls so far that they do fit, where it can.
 */
export function usePanelFit({ panelRef, choicesRef, footerRef, openerRef }: PanelFitRefs): void {
  useLayoutEffect(() => {
    const element = panelRef.current;
    const fields = choicesRef.current;
    const end = footerRef.current;
    if (!element || !fields || !end) return;

    const stickyTop = parseFloat(getComputedStyle(element).top) || 0;
    // Neither offset depends on how far the panel is scrolled or on `data-cramped`.
    const needed = () => fields.offsetTop + fields.offsetHeight + end.offsetHeight;
    const fit = () => {
      // Above its sticky line only at the end of the page, where it is pushed up.
      const top = Math.max(element.getBoundingClientRect().top, stickyTop);
      const room = Math.max(window.innerHeight - top - PANEL_GAP, 0);
      element.style.maxHeight = `${room}px`;
      element.toggleAttribute('data-cramped', needed() > room);
    };

    fit();
    const card = openerRef.current?.closest('li')?.getBoundingClientRect();
    if (card) {
      window.scrollBy({
        top: pageScroll({
          panelTop: element.getBoundingClientRect().top,
          stickyTop,
          needed: needed() + NEXT_FIELD,
          cardTop: card.top,
          cardBottom: card.bottom,
          windowHeight: window.innerHeight,
        }),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    }

    const resized = new ResizeObserver(fit);
    resized.observe(fields);
    resized.observe(end);
    window.addEventListener('scroll', fit, { passive: true });
    window.addEventListener('resize', fit);
    return () => {
      resized.disconnect();
      window.removeEventListener('scroll', fit);
      window.removeEventListener('resize', fit);
    };
  }, [panelRef, choicesRef, footerRef, openerRef]);
}
