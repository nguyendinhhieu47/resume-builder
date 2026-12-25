'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import type { ListSectionId } from '../../lib/editor-selection';
import { isEntryBack, putEntryBack, takeEntry, type RemovedEntry } from '../../lib/entry-removal';
import { entryActions } from './section-meta';

/** The message about the entry deleted last. The next one replaces it, or its undo would come late. */
let shown: { id: string; removed: RemovedEntry } | undefined;

function closeMessage() {
  if (shown) snackbars.close(shown.id);
  shown = undefined;
}

/**
 * Closes the message when there is nothing left for it to undo: the entry is back by another way
 * (the toolbar's undo, an older version), or the CV has closed. For the editor's frame, which
 * outlives the panel.
 */
export function useRemovalMessageCleanup(cv: UseCvBuilderReturn['cv']) {
  useEffect(() => {
    if (shown && isEntryBack(cv, shown.removed)) closeMessage();
  }, [cv]);
  useEffect(() => closeMessage, []);
}

/**
 * Deletes an entry and offers to undo that. The undo takes back the delete and nothing else: right
 * away it is the builder's own undo step; after further edits the entry is added again, and they stay.
 */
export function useEntryRemoval(builder: UseCvBuilderReturn) {
  const t = useTranslations('workbench.sections');
  const tToolbar = useTranslations('workbench.toolbar');
  const { cv, undoStep } = builder;

  /** Says whether there was such an entry. */
  return (sectionId: ListSectionId, itemId: string, title: string): boolean => {
    const removed = takeEntry(cv, sectionId, itemId);
    if (!removed) return false;
    if (sectionId === 'profiles') builder.removeProfile(itemId);
    else entryActions(builder, sectionId).remove(itemId);
    closeMessage();
    const id = snackbars.add({
      text: t('removed', { title }),
      closeLabel: tToolbar('close'),
      actionLabel: tToolbar('undo'),
      onAction: () => undoStep(cv, (prev) => putEntryBack(prev, removed)),
    });
    shown = { id, removed };
    return true;
  };
}
