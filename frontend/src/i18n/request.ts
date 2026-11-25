/**
 * @file request.ts
 * @description Server-only internationalization request configuration for next-intl.
 * Reads locale directly from the NEXT_LOCALE cookie without modifying URL paths.
 */

import 'server-only';
import { cookies } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';

export const SUPPORTED_LOCALES = ['vi', 'en'] as const;
export type AppLocale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: AppLocale = 'vi';

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const savedLocale = cookieStore.get('NEXT_LOCALE')?.value as AppLocale | undefined;

  const locale: AppLocale =
    savedLocale && SUPPORTED_LOCALES.includes(savedLocale)
      ? savedLocale
      : DEFAULT_LOCALE;

  const [common, editorial, workbench] = await Promise.all([
    import(`./messages/${locale}/common.json`),
    import(`./messages/${locale}/editorial.json`),
    import(`./messages/${locale}/workbench.json`),
  ]);

  return {
    locale,
    messages: {
      common: common.default,
      editorial: editorial.default,
      workbench: workbench.default,
    },
  };
});
