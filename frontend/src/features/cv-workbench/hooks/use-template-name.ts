'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';

import { templateNameOf } from '../lib/template-display';

/** What the template with this id is called, in the UI language. */
export function useTemplateName(): (id: string) => string {
  const t = useTranslations('common');
  return useCallback((id: string) => templateNameOf(id, (key) => t(key as never)), [t]);
}
