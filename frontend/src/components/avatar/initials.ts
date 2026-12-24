// A RegExp object, because the literal form needs a newer compile target than the project's.
const CJK = new RegExp('[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}]', 'u');

const LETTER_OR_NUMBER = new RegExp('[\\p{L}\\p{N}]', 'u');

/**
 * The letters and numbers of a word, as a reader sees them (an accent stays with its letter).
 * Punctuation and emoji are never initials.
 */
function graphemes(text: string): string[] {
  const all =
    typeof Intl.Segmenter === 'function'
      ? Array.from(new Intl.Segmenter().segment(text), (part) => part.segment)
      : Array.from(text);
  return all.filter((grapheme) => LETTER_OR_NUMBER.test(grapheme));
}

/**
 * First letter of the first and last word, or two letters of a single word. A Chinese,
 * Japanese or Korean name gives its first character. A name without letters or numbers gives ''.
 */
export function initials(name: string): string {
  const words = name
    .normalize('NFC')
    .split(/\s+/)
    .map(graphemes)
    .filter((word) => word.length > 0);
  if (words.length === 0) return '';

  const [first] = words;
  if (CJK.test(first[0])) return first[0];

  const letters = words.length === 1 ? first.slice(0, 2) : [first[0], words[words.length - 1][0]];
  return letters.join('').toUpperCase();
}
