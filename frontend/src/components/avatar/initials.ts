// A RegExp object, because the literal form needs a newer compile target than the project's.
const CJK = new RegExp('[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}]', 'u');

/** What a reader sees as characters: an accent stays with its letter. */
function graphemes(text: string): string[] {
  if (typeof Intl.Segmenter !== 'function') return Array.from(text);
  return Array.from(new Intl.Segmenter().segment(text), (part) => part.segment);
}

/**
 * First letter of the first and last word, or two letters of a single word. A Chinese,
 * Japanese or Korean name gives its first character. Blank gives ''.
 */
export function initials(name: string): string {
  const words = name.normalize('NFC').split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';

  const first = graphemes(words[0]);
  if (CJK.test(first[0])) return first[0];

  const letters = words.length === 1 ? first.slice(0, 2) : [first[0], graphemes(words[words.length - 1])[0]];
  return letters.join('').toUpperCase();
}
