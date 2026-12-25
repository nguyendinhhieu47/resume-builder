/**
 * @file parse-languages.ts
 * @description The languages of a CV and how well the person knows them. EzCV has five levels; other
 * words for a level, and test results, stay as they were written.
 */

import type { LanguageEntry } from '../../contracts/cv.contract.ts';
import { SUPPORTED_LOCALES } from '../../i18n/locales.ts';
import { getDocumentPdfLabels } from '../pdf-engine/pdf-labels.ts';
import { findFluency } from './normalize-cv.ts';
import { plainText } from './text-lines.ts';

type Fluency = LanguageEntry['fluency'];

const TEST_RE =
  /(?<![\p{L}\p{N}])(IELTS\s*[0-9.]+|TOEIC\s*\d+|TOEFL\s*(?:iBT\s*)?\d+|JLPT\s*N[1-5]|HSK\s*[1-6]|TOPIK\s*[1-6]|C[12]|B[12]|A[12])(?![\p{L}\p{N}])/iu;

/** The levels as EzCV prints them, in every language. */
const OWN_LEVELS = new Map<string, Fluency>(
  SUPPORTED_LOCALES.flatMap((locale) =>
    Object.entries(getDocumentPdfLabels(locale).fluency).map(([fluency, label]): [string, Fluency] => [label.toLowerCase(), fluency as Fluency])
  )
);

/**
 * From which result on a test stands for C1, B2 and B1, as its makers compare it with the CEFR
 * (ielts.org, ets.org, Hanban; for TOPIK, whose makers publish none, the usual comparison).
 */
const TESTS: readonly { name: string; max: number; from: readonly [number, number, number] }[] = [
  { name: 'IELTS', max: 9, from: [7, 5.5, 4] },
  { name: 'TOEIC', max: 990, from: [945, 785, 550] },
  // Since 2026 TOEFL has bands from 1 to 6.
  { name: 'TOEFL', max: 6, from: [5, 4, 3] },
  { name: 'TOEFL', max: 120, from: [95, 72, 44] },
  { name: 'HSK', max: 9, from: [5, 4, 3] },
  { name: 'TOPIK', max: 6, from: [5, 4, 3] },
];
const RESULT_RE = /(?<![\p{L}\p{N}])(IELTS|TOEIC|TOEFL|HSK|TOPIK)(?:\s*(?:iBT|Academic|L&R|LR|level|band|cấp|I{1,2}(?!\p{L})))*[\s:：–-]*(\d+(?:[.,]\d+)?)/iu;
/** Most who pass N1 or N2 are at B2, and at B1 with N3 (jlpt.jp). */
const JLPT_RE = /(?<![\p{L}\p{N}])N([1-5])(?![\p{L}\p{N}])/iu;

function levelOfTest(text: string): Fluency | undefined {
  const jlpt = JLPT_RE.exec(text)?.[1];
  if (jlpt) return jlpt <= '2' ? 'professional' : jlpt === '3' ? 'intermediate' : 'elementary';
  const [, name, digits] = RESULT_RE.exec(text) ?? [];
  if (!name) return undefined;
  const result = Number(digits.replace(',', '.'));
  const test = TESTS.find((one) => one.name === name.toUpperCase() && result <= one.max);
  return test && ((['fluent', 'professional', 'intermediate'] as const).find((_, index) => result >= test.from[index]) ?? 'elementary');
}

type Level = Pick<LanguageEntry, 'fluency' | 'certification'> & { isLevelUnknown?: true };

/** An entry needs a level: one that nobody said is marked. */
function levelOf(text: string): Level {
  const fluency = findFluency(text) ?? levelOfTest(text);
  return fluency ? { fluency } : { fluency: 'professional', isLevelUnknown: true };
}

export const withoutKnownLevel = (languages: readonly { language: string; isLevelUnknown?: true }[]): string[] =>
  languages.filter(({ language, isLevelUnknown }) => language && isLevelUnknown).map(({ language }) => language);

/** Words that `findFluency` turns into a level, and those that say nothing without them. */
const LEVEL_WORDS_RE = new RegExp(
  [
    'native|bilingual|mother tongue|fluent|professional|elementary|basic|beginner|intermediate|conversational|working|limited|full|speaker|proficiency|proficient|level|or',
    'bản ngữ|tiếng mẹ đẻ|thành thạo|trôi chảy|cơ bản|sơ cấp|trung cấp|giao tiếp|trình độ|mức',
    '母語|母语|ネイティブ|流暢|流畅|流利|初級|初级|中級|中级|日常会話|日常|ビジネス|レベル|水平|程度|모국어|원어민|유창함?|초급|중급|비즈니스|수준',
  ]
    .flatMap((words, index) => (index === 2 ? [words] : [`(?<!\\p{L})(?:${words})(?!\\p{L})`]))
    .join('|'),
  'giu'
);

/** `certification` has the words that the level alone would lose: "IELTS 6.5", "Khá". */
export function readLanguageLevel(raw: string): Level {
  const text = raw.trim().replace(/^[(（](.*)[)）]$/u, '$1').trim();
  const test = TEST_RE.exec(text)?.[1].trim();
  const level = (test ? text.replace(test, ' ') : text).replace(/[()（）\s]+$|^[()（）\s]+/gu, '');
  const own = OWN_LEVELS.get(level.toLowerCase());
  if (own) return { fluency: own, ...(test ? { certification: test } : {}) };

  const others = level.replace(LEVEL_WORDS_RE, ' ');
  const certification = /[\p{L}\p{N}]/u.test(others) ? text : test;
  return { ...levelOf(text), ...(certification ? { certification } : {}) };
}

/** The line without the words that the level of an entry says already. */
export function withoutLevel(line: string): string {
  const text = line.toLowerCase();
  const own = [...OWN_LEVELS.keys()].filter((label) => text.includes(label)).sort((a, b) => b.length - a.length)[0];
  return (own ? text.replace(own, ' ') : text).replace(LEVEL_WORDS_RE, ' ');
}

/** "Anh: C1 Nhật: N3" and "German (native), English" have an entry for each language. */
function splitLanguages(line: string): string[] {
  return line.split(/\s{2,}|\t|[;|•]/).map((part) => part.trim()).filter(Boolean).flatMap((part) => {
    const starts = [...part.matchAll(/(?:^|\s)((?:Tiếng\s+\p{L}+|[A-ZÀ-Ỵ]\p{L}{1,18})\s*[:：])/gu)].map(
      (match) => match.index + match[0].indexOf(match[1])
    );
    if (starts.length >= 2) return starts.map((start, index) => part.slice(start, starts[index + 1]).trim());
    const items = part.split(/\s*[,，、]\s*(?![^(（]*[)）])/);
    const areLanguages = items.every((item, index) => index === 0 || (/^[\p{Lu}\p{Lo}]/u.test(item) && !/^[đ\p{Ll}]/u.test(item) && TEST_RE.exec(item)?.index !== 0));
    return areLanguages ? items : [part];
  });
}

function readLanguage(text: string): Level & Pick<LanguageEntry, 'language'> {
  const named = /^([^:：(（–—-]+?)\s*(?:[:：–—-]\s*(.+)|([(（].+[)）]))$/u.exec(text);
  if (named) return { language: named[1].trim(), ...readLanguageLevel(named[2] ?? named[3]) };
  // Without a sign between them the words stay with the language.
  const test = TEST_RE.exec(text)?.[1];
  const language = (test ? text.replace(test, '') : text).replace(/[()（）:：]/g, ' ').replace(/\s+/g, ' ').trim();
  return { language: language || text, ...levelOf(text), ...(test ? { certification: test.trim() } : {}) };
}

/** "Thành thạo (JLPT" and "N2)": a narrow column broke the line inside the brackets. */
function joinBrackets(lines: readonly string[]): string[] {
  const joined: string[] = [];
  for (const line of lines) {
    if (/[(（][^)）]*$/.test(joined.at(-1) ?? '') && /^[^(（]*[)）]/.test(line)) joined.push(`${joined.pop()} ${line}`);
    else joined.push(line);
  }
  return joined;
}

export function parseLanguagesSection(lines: string[]): (LanguageEntry & Level)[] {
  return joinBrackets(lines.map(plainText).filter(Boolean))
    .flatMap(splitLanguages)
    .map((text) => ({ id: crypto.randomUUID(), ...readLanguage(text), hidden: false }));
}
