export const SUPPORTED_LOCALES = ['vi', 'en', 'zh-CN', 'zh-TW', 'ja', 'ko'] as const;

export type AppLocale = (typeof SUPPORTED_LOCALES)[number];
export type DocumentLanguage = 'auto' | AppLocale;

export const DEFAULT_LOCALE: AppLocale = 'vi';

export interface LocaleMeta {
  code: AppLocale;
  shortLabel: string;
  nativeLabel: string;
  intlTag: string;
  isCjk: boolean;
}

export const LOCALE_META: Record<AppLocale, LocaleMeta> = {
  vi: {
    code: 'vi',
    shortLabel: 'VI',
    nativeLabel: 'Tiếng Việt',
    intlTag: 'vi-VN',
    isCjk: false,
  },
  en: {
    code: 'en',
    shortLabel: 'EN',
    nativeLabel: 'English',
    intlTag: 'en-US',
    isCjk: false,
  },
  'zh-CN': {
    code: 'zh-CN',
    shortLabel: '简中',
    nativeLabel: '简体中文',
    intlTag: 'zh-CN',
    isCjk: true,
  },
  'zh-TW': {
    code: 'zh-TW',
    shortLabel: '繁中',
    nativeLabel: '繁體中文',
    intlTag: 'zh-TW',
    isCjk: true,
  },
  ja: {
    code: 'ja',
    shortLabel: 'JA',
    nativeLabel: '日本語',
    intlTag: 'ja-JP',
    isCjk: true,
  },
  ko: {
    code: 'ko',
    shortLabel: 'KO',
    nativeLabel: '한국어',
    intlTag: 'ko-KR',
    isCjk: true,
  },
};

export function normalizeLocale(raw?: string | null): AppLocale {
  if (!raw) return DEFAULT_LOCALE;
  const trimmed = raw.trim();
  if ((SUPPORTED_LOCALES as readonly string[]).includes(trimmed)) {
    return trimmed as AppLocale;
  }

  const lower = trimmed.toLowerCase();
  if (lower === 'zh' || lower === 'zh-cn' || lower.startsWith('zh-hans') || lower === 'zh-sg') {
    return 'zh-CN';
  }
  if (
    lower === 'zh-tw' ||
    lower.startsWith('zh-hant') ||
    lower === 'zh-hk' ||
    lower === 'zh-mo'
  ) {
    return 'zh-TW';
  }
  if (lower === 'ja' || lower.startsWith('ja-')) return 'ja';
  if (lower === 'ko' || lower.startsWith('ko-')) return 'ko';
  if (lower === 'en' || lower.startsWith('en-')) return 'en';
  if (lower === 'vi' || lower.startsWith('vi-')) return 'vi';

  return DEFAULT_LOCALE;
}

export function resolveDocumentLanguage(
  docLang: DocumentLanguage | undefined,
  uiLocale: string
): AppLocale {
  if (!docLang || docLang === 'auto') {
    return normalizeLocale(uiLocale);
  }
  return normalizeLocale(docLang);
}

export function formatLocalizedDate(
  value: string | number | Date,
  locale: string,
  options?: Intl.DateTimeFormatOptions
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const normalized = normalizeLocale(locale);
  const tag = LOCALE_META[normalized].intlTag;
  return new Intl.DateTimeFormat(tag, options ?? { dateStyle: 'medium' }).format(date);
}

export function formatLocalizedDateTime(
  value: string | number | Date,
  locale: string
): string {
  return formatLocalizedDate(value, locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}
