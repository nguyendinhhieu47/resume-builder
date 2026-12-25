/**
 * @file jd-extract.ts
 * @description The keywords of a job description in any of the six languages.
 */

import { MAX_JD_KEYWORDS } from './jd-keywords.ts';
import { CURATED_TERMS, JD_STOPWORDS } from './jd-terms.ts';
import { canonicalTerm, findTerm, WORD } from './term-match.ts';

/** Capitalised words and acronyms, whole: `Tuy` is not taken from `Tuyển`. */
const CAPITALISED_WORD = new RegExp(`(?<!${WORD})[A-Z][A-Za-z0-9+&/.-]{2,18}(?!${WORD})`, 'gu');
const LOWERCASE_WORD = new RegExp(`(?<!${WORD})[a-z0-9+#.-]{5,20}(?!${WORD})`, 'gu');

const CJK_LETTER = '[\\u4E00-\\u9FFF\\u30A0-\\u30FF\\uAC00-\\uD7AF]';
/** Chinese has no spaces: a longer run of characters is a sentence, not a term. */
const CHINESE_TERM = new RegExp(`(?<!${CJK_LETTER})${CJK_LETTER}{2,4}(?!${CJK_LETTER})`, 'gu');
const KANA_OR_HANGUL_TERM = new RegExp(`(?<!${CJK_LETTER})${CJK_LETTER}{2,8}(?!${CJK_LETTER})`, 'gu');
const KANA_OR_HANGUL = /[\u3040-\u30FF\uAC00-\uD7AF]/;

const KOREAN_VERB_ENDING = /(?:니다|하는|있는|되는|하고|하며|하여|해서|세요|[한된할될]|있으신|하신)$/;
/** A Korean word without its particle; `null` when it is a verb. */
function koreanNoun(word: string): string | null {
  if (!/[\uAC00-\uD7AF]$/.test(word)) return word;
  if (KOREAN_VERB_ENDING.test(word)) return null;
  const noun = word.replace(/(?:에서|으로|[을를은는의])$/, '');
  // `이` and `가` end many nouns as well.
  const subject = word.replace(/[이가]$/, '');
  return JD_STOPWORDS.has(subject) ? null : noun;
}

/** How often each word comes, the most frequent first. */
function byFrequency(words: string[]): [string, number][] {
  const count = new Map<string, number>();
  words.forEach((word) => count.set(word, (count.get(word) ?? 0) + 1));
  return [...count].sort((a, b) => b[1] - a[1]);
}

/** The post without its known skills of several words: `Power` in `Power BI` is no skill of its own. */
function withoutPhrases(jd: string): string {
  let rest = jd;
  for (const term of CURATED_TERMS.filter((name) => name.includes(' '))) {
    for (let found = findTerm(rest, term); found; found = findTerm(rest, term)) rest = rest.replaceAll(found, ' | ');
  }
  return rest;
}

export function extractDomainKeywordsFromJd(text: string, limit = MAX_JD_KEYWORDS): string[] {
  // Accents as one character, or a letter would look like the end of its word.
  const jd = text.normalize('NFC');
  const lower = jd.toLowerCase();
  const found = new Map<string, string>();

  const add = (term: string) => {
    const clean = term.trim().toLowerCase();
    const name = canonicalTerm(clean);
    if (found.size >= limit || clean.length < 2 || JD_STOPWORDS.has(clean) || found.has(name)) return;
    found.set(name, clean);
  };

  // 1. Known skills
  for (const term of CURATED_TERMS) if (findTerm(lower, term)) add(term);
  const rest = withoutPhrases(jd);
  // 2. Capitalised words and acronyms (IELTS, GDPR, HubSpot)
  for (const word of rest.match(CAPITALISED_WORD) ?? []) {
    const clean = word.replace(/[.,;:()/&-]+$/g, '');
    if (clean.length >= 3) add(clean);
  }
  // 3. Chinese, Japanese and Korean terms that stand by themselves
  const cjkTerms = jd.match(KANA_OR_HANGUL.test(jd) ? KANA_OR_HANGUL_TERM : CHINESE_TERM) ?? [];
  byFrequency(cjkTerms.map(koreanNoun).filter((term) => term !== null)).forEach(([term]) => add(term));
  // 4. Words that come more than once, for a post in small letters only
  byFrequency((rest.toLowerCase().match(LOWERCASE_WORD) ?? []).filter((word) => !/^\d+$/.test(word)))
    .filter(([, times]) => times >= 2)
    .forEach(([word]) => add(word));

  return [...found.values()];
}
