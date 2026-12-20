'use client';

import { useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { resolveTemplateDisplay, type TemplateDisplayText } from '../lib/template-display';
import type { CvTemplate } from '../lib/templates';

/** Returns a function giving the localised display text of a template. */
export function useTemplateDisplay(): (tpl: CvTemplate) => TemplateDisplayText {
  const t = useTranslations('common');
  return useCallback((tpl: CvTemplate) => resolveTemplateDisplay(tpl, (key) => t(key as never)), [t]);
}
