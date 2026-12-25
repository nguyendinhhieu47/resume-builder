const isComma = (char: string) => char === ',' || char === '，' || char === '、';

/** The brackets of a text: from where to where each pair goes, and those still open at the end. */
function bracketsIn(text: string) {
  const pairs: Array<[number, number]> = [];
  const open: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if ('(（'.includes(text[i])) open.push(i);
    else if (')）'.includes(text[i]) && open.length > 0) pairs.push([open.pop()!, i]);
  }
  return { pairs, open };
}

/** The tags in a text that somebody typed or pasted as a list. */
export function splitTags(text: string): string[] {
  const { pairs } = bracketsIn(text);
  const tags: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    // Not the commas of `1,000` and `Excel (VLOOKUP, Pivot)`.
    if (!isComma(text[i]) || /^\d,\d$/.test(text.slice(i - 1, i + 2)) || pairs.some(([from, to]) => from < i && i < to)) continue;
    tags.push(text.slice(start, i));
    start = i + 1;
  }
  return [...tags, text.slice(start)].map((tag) => tag.trim()).filter(Boolean);
}

/** Whether a comma typed after the text ends the tag, and is not one of `1,000` or in brackets. */
export const endsTag = (text: string): boolean => !/\d$/.test(text) && bracketsIn(text).open.length === 0;
