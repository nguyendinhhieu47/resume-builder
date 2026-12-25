import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  DEFAULT_LOCALE,
  LOCALE_META,
  SUPPORTED_LOCALES,
  formatLocalizedDate,
  formatLocalizedDateTime,
  normalizeLocale,
  resolveDocumentLanguage,
} from '../locales.ts';

const MESSAGES_DIR = path.resolve(import.meta.dirname, '../messages');
const NAMESPACES = ['billing', 'common', 'credits', 'editorial', 'workbench', 'workspace'] as const;

type JsonValue = string | number | boolean | null | JsonObject | JsonValue[];
interface JsonObject {
  [key: string]: JsonValue;
}

function collectLeafEntries(node: JsonObject, prefix = ''): Map<string, string> {
  const entries = new Map<string, string>();
  for (const [key, value] of Object.entries(node)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      entries.set(fullKey, value);
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [childKey, childVal] of collectLeafEntries(value as JsonObject, fullKey)) {
        entries.set(childKey, childVal);
      }
    }
  }
  return entries;
}

function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{[a-zA-Z0-9_]+\}/g);
  return matches ? [...new Set(matches)].sort() : [];
}

test('all 6 locales have identical keys, non-empty strings, and matching ICU placeholders', () => {
  for (const ns of NAMESPACES) {
    const enPath = path.join(MESSAGES_DIR, 'en', `${ns}.json`);
    const enJson = JSON.parse(fs.readFileSync(enPath, 'utf8')) as JsonObject;
    const enLeaves = collectLeafEntries(enJson);

    assert.ok(enLeaves.size > 0, `${ns} en catalog must not be empty`);

    for (const locale of SUPPORTED_LOCALES) {
      const locPath = path.join(MESSAGES_DIR, locale, `${ns}.json`);
      assert.ok(fs.existsSync(locPath), `missing ${locale}/${ns}.json`);

      const locJson = JSON.parse(fs.readFileSync(locPath, 'utf8')) as JsonObject;
      const locLeaves = collectLeafEntries(locJson);

      for (const [key, enValue] of enLeaves.entries()) {
        assert.ok(locLeaves.has(key), `${locale}/${ns}.json missing key "${key}"`);
        const locValue = locLeaves.get(key)!;
        const allowEmptyFallbackNotice =
          ns === 'editorial' &&
          key === 'blogPage.fallbackNotice' &&
          (locale === 'en' || locale === 'vi');
        if (!allowEmptyFallbackNotice) {
          assert.ok(locValue.trim().length > 0, `${locale}/${ns}.json key "${key}" is empty`);
        }

        const enVars = extractPlaceholders(enValue);
        const locVars = extractPlaceholders(locValue);
        assert.deepEqual(
          locVars,
          enVars,
          `${locale}/${ns}.json key "${key}" placeholder mismatch: expected ${enVars.join(', ')}, got ${locVars.join(', ')}`
        );
      }

      for (const extraKey of locLeaves.keys()) {
        assert.ok(
          enLeaves.has(extraKey),
          `${locale}/${ns}.json has extra key "${extraKey}" not in en/${ns}.json`
        );
      }
    }
  }
});

test('normalizeLocale handles region aliases and unknown codes safely', () => {
  assert.equal(normalizeLocale(undefined), DEFAULT_LOCALE);
  assert.equal(normalizeLocale(null), DEFAULT_LOCALE);
  assert.equal(normalizeLocale('vi'), 'vi');
  assert.equal(normalizeLocale('vi-VN'), 'vi');
  assert.equal(normalizeLocale('en-US'), 'en');
  assert.equal(normalizeLocale('zh'), 'zh-CN');
  assert.equal(normalizeLocale('zh-CN'), 'zh-CN');
  assert.equal(normalizeLocale('zh-Hans'), 'zh-CN');
  assert.equal(normalizeLocale('zh-TW'), 'zh-TW');
  assert.equal(normalizeLocale('zh-HK'), 'zh-TW');
  assert.equal(normalizeLocale('zh-Hant'), 'zh-TW');
  assert.equal(normalizeLocale('ja-JP'), 'ja');
  assert.equal(normalizeLocale('ko-KR'), 'ko');
  assert.equal(normalizeLocale('fr-FR'), DEFAULT_LOCALE);
});

test('resolveDocumentLanguage prioritizes explicit language over UI auto-match', () => {
  assert.equal(resolveDocumentLanguage('auto', 'vi'), 'vi');
  assert.equal(resolveDocumentLanguage(undefined, 'ja'), 'ja');
  assert.equal(resolveDocumentLanguage('zh-TW', 'en'), 'zh-TW');
  assert.equal(resolveDocumentLanguage('ko', 'vi'), 'ko');
});

test('LOCALE_META and localized formatters work for all 6 locales', () => {
  const sampleDate = '2026-03-15T10:30:00.000Z';
  for (const locale of SUPPORTED_LOCALES) {
    assert.ok(LOCALE_META[locale].nativeLabel.length > 0);
    assert.ok(LOCALE_META[locale].intlTag.length > 0);
    assert.ok(formatLocalizedDate(sampleDate, locale).length > 0);
    assert.ok(formatLocalizedDateTime(sampleDate, locale).length > 0);
  }
  assert.equal(LOCALE_META['zh-CN'].isCjk, true);
  assert.equal(LOCALE_META['zh-TW'].isCjk, true);
  assert.equal(LOCALE_META.ja.isCjk, true);
  assert.equal(LOCALE_META.ko.isCjk, true);
  assert.equal(LOCALE_META.vi.isCjk, false);
  assert.equal(LOCALE_META.en.isCjk, false);
});
