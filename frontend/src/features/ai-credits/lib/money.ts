/**
 * @file money.ts
 * @description Amounts in đồng: as people read them, and as a banking app takes them.
 */

import { LOCALE_META, normalizeLocale } from '../../../i18n/locales.ts';

/** "25.000đ" in Vietnamese, the way it is written there; elsewhere as that language writes đồng. */
export function formatVnd(amount: number, locale: string): string {
  const known = normalizeLocale(locale);
  const tag = LOCALE_META[known].intlTag;
  if (known === 'vi') return `${new Intl.NumberFormat(tag, { maximumFractionDigits: 0 }).format(amount)}đ`;
  return new Intl.NumberFormat(tag, { style: 'currency', currency: 'VND' }).format(amount);
}

export const copyableAmount = (amount: number): string => String(amount);

export const withoutSpaces = (text: string): string => text.replace(/\s/g, '');
