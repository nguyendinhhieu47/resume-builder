'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';

/** Shows a short message that something is done. Works after the page has been left, too. */
export function useNotice(): (text: string) => void {
  const tWorkspace = useTranslations('common.workspace');
  const closeLabel = tWorkspace('close');
  return useCallback((text) => void snackbars.add({ text, closeLabel }), [closeLabel]);
}
