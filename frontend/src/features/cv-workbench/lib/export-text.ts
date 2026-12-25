/**
 * @file export-text.ts
 * @description Texts of several lines in the exported files. Markdown and HTML both read a single
 * line break as a space.
 */

const withPlainBreaks = (text: string) => text.trim().replace(/[ \t]*\r\n?|[ \t]+\n/g, '\n');

export function markdownLines(text: string): string {
  return withPlainBreaks(text).replace(/([^\n])\n(?!\n)/g, '$1  \n');
}

/** A list item; without the indent its second line could end the list. */
export function markdownItem(text: string): string {
  return `- ${markdownLines(text).replace(/\n(?!\n)/g, '\n  ')}`;
}

/** `escaped` goes into the page as it is, so it must have no HTML of its own. */
export function htmlLines(escaped: string): string {
  return withPlainBreaks(escaped).replace(/\n/g, '<br>');
}
