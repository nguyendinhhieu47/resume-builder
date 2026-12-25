import { useEffect } from 'react';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';
import { registerWorkspaceCleanupHook } from '@/lib/workspace-store';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';

/** The message about the job description cleared last. */
let shownId: string | undefined;

function closeMessage() {
  if (shownId) snackbars.close(shownId);
  shownId = undefined;
}

/**
 * Closes the message when its undo would write over a newer text, or into another CV. For the
 * editor's frame, which outlives the panel: until the message times out, its undo is the only way
 * back, because the toolbar's undo knows nothing of the job description. It also goes with the work
 * of its author: an undo after signing out would store the text again.
 */
export function useJdClearCleanup({ targetJd, getOwner }: Pick<UseCvBuilderReturn, 'targetJd' | 'getOwner'>) {
  useEffect(() => {
    if (targetJd !== '') closeMessage();
  }, [targetJd]);
  useEffect(() => {
    const unregister = registerWorkspaceCleanupHook((whose) => {
      if (whose === 'everyone' || getOwner().isGuest) closeMessage();
    });
    return () => {
      unregister();
      closeMessage();
    };
  }, [getOwner]);
}

/** Clears the job description and offers to bring it back. */
export function useJdClear({ targetJd, setTargetJd }: Pick<UseCvBuilderReturn, 'targetJd' | 'setTargetJd'>) {
  const t = useTranslations('workbench.check');
  const tToolbar = useTranslations('workbench.toolbar');

  return () => {
    setTargetJd('');
    closeMessage();
    shownId = snackbars.add({
      text: t('jdCleared'),
      closeLabel: tToolbar('close'),
      actionLabel: tToolbar('undo'),
      onAction: () => setTargetJd(targetJd),
    });
  };
}
