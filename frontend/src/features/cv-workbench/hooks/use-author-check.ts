'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';

import { snackbars } from '@/components/snackbar';

import type { UseCvBuilderReturn } from './use-cv-builder';

/** Whether something may be sent for whoever has the CV open; says why when they are not here. */
export function useAuthorCheck(getOwner: UseCvBuilderReturn['getOwner']): () => boolean {
  const t = useTranslations();
  return useCallback(() => {
    const access = getOwner().access();
    if (access === 'open') return true;
    const why = access === 'discarded' ? 'common.workspace.guestWorkDeleted' : 'workbench.ai.notice.session';
    snackbars.add({ text: t(why), closeLabel: t('common.workspace.close') });
    return false;
  }, [getOwner, t]);
}
