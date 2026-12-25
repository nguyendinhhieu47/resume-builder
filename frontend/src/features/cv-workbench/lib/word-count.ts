/** Chinese and Japanese put no spaces between words. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

export function countWords(text: string): number {
  if (!UNSPACED.test(text)) return text.split(/\s+/).filter(Boolean).length;
  const words = new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text);
  return [...words].filter((word) => word.isWordLike).length;
}

/** The length of a summary that `workbench.basics.wordCount` advises. */
export function isGoodLength(words: number): boolean {
  return words >= 35 && words <= 60;
}
