'use client';

import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import { putEntryBack, takeEntry } from '../../lib/entry-removal';
import { entryActions, type BodySectionId } from './section-meta';

/** The message about the entry deleted last. The next one replaces it, or its undo would come late. */
let shown: string | undefined;

/** For when the CV closes: its undo could not reach the CV any more. */
export function closeRemovalMessage() {
  if (shown) snackbars.close(shown);
  shown = undefined;
}

/**
 * Deletes an entry and offers to undo that. The undo takes back the delete and nothing else: right
 * away it is the builder's own undo step; after further edits the entry is added again, and they stay.
 */
export function useEntryRemoval(builder: UseCvBuilderReturn) {
  const t = useTranslations('workbench.sections');
  const tToolbar = useTranslations('workbench.toolbar');
  const { cv, undoStep } = builder;

  return (sectionId: BodySectionId, itemId: string, title: string) => {
    const removed = takeEntry(cv, sectionId, itemId);
    if (!removed) return;
    entryActions(builder, sectionId).remove(itemId);
    closeRemovalMessage();
    shown = snackbars.add({
      text: t('removed', { title }),
      closeLabel: tToolbar('close'),
      actionLabel: tToolbar('undo'),
      onAction: () => undoStep(cv, (prev) => putEntryBack(prev, removed)),
    });
  };
}
