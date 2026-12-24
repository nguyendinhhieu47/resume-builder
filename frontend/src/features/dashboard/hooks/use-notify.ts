'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';

/** Shows a snackbar and returns its id, for `snackbars.close`. */
export function useNotify() {
  const t = useTranslations('workspace.dashboard');

  return useCallback(
    (text: string, action?: { label: string; onAction: () => void }): string =>
      snackbars.add({
        text,
        closeLabel: t('close'),
        actionLabel: action?.label,
        onAction: action?.onAction,
      }),
    [t],
  );
}
