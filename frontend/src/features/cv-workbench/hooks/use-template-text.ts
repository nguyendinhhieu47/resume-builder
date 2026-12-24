'use client';

import { useCallback } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { TEMPLATE_ROLES } from '../lib/template-facts';
import type { CvTemplate } from '../lib/templates';
import { useTemplateDisplay } from './use-template-display';

export interface TemplateText {
  name: string;
  /** Whom it suits, as one line. */
  bestFor: string;
  /** Only photo templates bring their own; for the others see `templateFeatures`. */
  features?: string[];
}

/** Returns a function giving the text the gallery shows for a template, all of it translated. */
export function useTemplateText(): (template: CvTemplate) => TemplateText {
  const t = useTranslations('editorial.templates');
  const locale = useLocale();
  const display = useTemplateDisplay();

  return useCallback(
    (template) => {
      const { name, bestFor, features } = display(template);
      if (template.category === 'photo') return { name, bestFor, features };
      const roles = new Intl.ListFormat(locale).format(
        (TEMPLATE_ROLES[template.id] ?? []).map((role) => t(`roles.${role}`)),
      );
      return { name, bestFor: roles.charAt(0).toLocaleUpperCase(locale) + roles.slice(1) };
    },
    [display, locale, t],
  );
}
