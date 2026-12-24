'use client';

import { useEffect, useRef, useState } from 'react';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { entriesAfterBack, focusEntry, isEntryOpen, toggleEntry, type OpenEntries } from '../../lib/open-entries';
import { parseWorkbenchUrlState } from '../../lib/workbench-url-state';
import type { BodySectionId } from './section-meta';

/**
 * Several entries can be open at once; the selection (which the CV sheet and the URL follow) is the
 * one opened or typed in last.
 */
export function useOpenEntries({ selection, setSelection }: Pick<UseCvBuilderReturn, 'selection' | 'setSelection'>) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const latestSelection = useRef(selection);

  useEffect(() => {
    latestSelection.current = selection;
  }, [selection]);

  useEffect(() => {
    const handlePopState = () => {
      const left = latestSelection.current;
      const now = parseWorkbenchUrlState(window.location.search).state.selection;
      setExpanded((prev) => entriesAfterBack(prev, left, now));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const open: OpenEntries = { expanded, selectedId: selection?.kind === 'item' ? selection.itemId : null };

  const apply = (sectionId: BodySectionId, next: OpenEntries) => {
    setExpanded(next.expanded);
    if (next.selectedId === open.selectedId) return;
    setSelection(
      next.selectedId ? { kind: 'item', sectionId, itemId: next.selectedId } : { kind: 'section', sectionId },
    );
  };

  return {
    isOpen: (id: string) => isEntryOpen(open, id),
    selectedId: open.selectedId,
    toggle: (sectionId: BodySectionId, id: string) => apply(sectionId, toggleEntry(open, id)),
    /** Focus moved into an open entry, or it was just added. */
    focus: (sectionId: BodySectionId, id: string) => {
      if (id !== open.selectedId) apply(sectionId, focusEntry(open, id));
    },
    closeAll: () => setExpanded(new Set()),
  };
}
