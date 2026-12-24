'use client';

import { useEffect, useRef, type RefObject } from 'react';

import { matchesMediaQuery } from '@/lib/use-media-query';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';

/**
 * Scrolls the selected entry into the panel, wherever it was selected: here, on the CV sheet or by
 * the URL. On phones the sheet covers the panel, so a selection made there waits until it is back.
 */
export function useRevealSelection(
  rootRef: RefObject<HTMLElement | null>,
  { selection, viewMode }: Pick<UseCvBuilderReturn, 'selection' | 'viewMode'>,
) {
  const revealed = useRef<UseCvBuilderReturn['selection']>(null);

  useEffect(() => {
    if (selection?.kind !== 'item' || revealed.current === selection) return;
    const frame = requestAnimationFrame(() => {
      const card = rootRef.current?.querySelector<HTMLElement>(`[data-entry-id="${CSS.escape(selection.itemId)}"]`);
      if (!card || card.offsetParent === null) return;
      revealed.current = selection;
      // Typing in it already: moving the page would take the field away from under the user.
      if (card.contains(document.activeElement) && document.activeElement?.matches('input, textarea, select')) return;
      card.scrollIntoView({
        behavior: matchesMediaQuery('(prefers-reduced-motion: reduce)') ? 'auto' : 'smooth',
        block: 'nearest',
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [rootRef, selection, viewMode]);
}
