'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from 'next-intl';

import { normalizeLocale, type AppLocale } from './locales';

function persistLocalePreference(nextLocale: AppLocale): void {
  window.localStorage.setItem('NEXT_LOCALE', nextLocale);
  document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=31536000; SameSite=Lax`;
  document.documentElement.lang = nextLocale;
}

/** The interface language, and a way to change it: remembered, then re-rendered by the server in place. */
export function useChangeLocale(): { locale: AppLocale; changeLocale(next: AppLocale): void } {
  const router = useRouter();
  const locale = normalizeLocale(useLocale());

  const changeLocale = useCallback(
    (next: AppLocale) => {
      if (next === locale) return;
      persistLocalePreference(next);
      router.refresh();
    },
    [locale, router],
  );

  return { locale, changeLocale };
}
