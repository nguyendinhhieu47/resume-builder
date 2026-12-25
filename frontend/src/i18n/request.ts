/**
 * @file request.ts
 * @description Server-only internationalization request configuration for next-intl.
 * Reads locale directly from the NEXT_LOCALE cookie without modifying URL paths.
 */

import 'server-only';
import { cookies } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  normalizeLocale,
  type AppLocale,
} from './locales';

export { DEFAULT_LOCALE, SUPPORTED_LOCALES, type AppLocale };

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const savedLocale = cookieStore.get('NEXT_LOCALE')?.value;
  const locale: AppLocale = normalizeLocale(savedLocale);

  const [billing, common, credits, editorial, workbench, workspace] = await Promise.all([
    import(`./messages/${locale}/billing.json`),
    import(`./messages/${locale}/common.json`),
    import(`./messages/${locale}/credits.json`),
    import(`./messages/${locale}/editorial.json`),
    import(`./messages/${locale}/workbench.json`),
    import(`./messages/${locale}/workspace.json`),
  ]);

  return {
    locale,
    messages: {
      billing: billing.default,
      common: common.default,
      credits: credits.default,
      editorial: editorial.default,
      workbench: workbench.default,
      workspace: workspace.default,
    },
  };
});
