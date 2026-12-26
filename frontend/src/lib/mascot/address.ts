import type { AppLocale } from '../../i18n/locales.ts';

const ASKED: readonly AppLocale[] = ['vi', 'zh-CN', 'zh-TW'];

/** The other languages have one word for everybody. */
export const asksAddress = (locale: AppLocale): boolean => ASKED.includes(locale);

export interface AddressForms {
  you: string;
  /** At the beginning of a sentence. */
  You: string;
}

export function addressForms(word: string): AddressForms {
  const [first = '', ...rest] = word;
  return { you: word, You: first.toLocaleUpperCase() + rest.join('') };
}
