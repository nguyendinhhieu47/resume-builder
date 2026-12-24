'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';

/** What this page showed last, from whichever part of it. */
let lastShown: string | undefined;

/**
 * Shows a snackbar and returns its id, for `snackbars.close`. The page's previous one makes way:
 * queued behind it, a result or an Undo would appear long after its action. A document whose Undo
 * is closed this way can still be restored from the trash.
 */
export function useNotify() {
  const t = useTranslations('workspace.dashboard');

  return useCallback(
    (text: string, action?: { label: string; onAction: () => void }): string => {
      if (lastShown) snackbars.close(lastShown);
      lastShown = snackbars.add({
        text,
        closeLabel: t('close'),
        actionLabel: action?.label,
        onAction: action?.onAction,
      });
      return lastShown;
    },
    [t],
  );
}
