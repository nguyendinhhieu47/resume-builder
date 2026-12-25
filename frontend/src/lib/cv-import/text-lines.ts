/**
 * @file text-lines.ts
 * @description The lines of an extracted CV, and what is found inside one: bullets, columns, addresses.
 */

import { isPageNumberLine } from './page-chrome.ts';

/** The last ones are the bullets of Word's own fonts. A Japanese "・" needs no space behind it. */
export const BULLET_PREFIX_RE =
  /^(?:(?:[-+•●○▪▫■□◆◇◦‣⁃∙·*▸►➢➤✓✔❖–—\uF0A7\uF0B7\uF0D8\uF0FC\uF076]|\d+[.)]|o(?=\s+\p{Lu}))\s+|・\s*)/u;

export const EMAIL_SEARCH_RE =
  /[A-Za-z0-9][A-Za-z0-9._'+\-]*@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}/;

export const URL_SEARCH_RE = /(?:https?:\/\/|www\.)[^\s<>()|]+/gi;

export function normalizeInputLines(rawText: string): string[] {
  return rawText
    .replace(/\u200B|\uFEFF/g, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+$/g, ''))
    .filter((line) => !isPageNumberLine(line));
}

export function stripMarkdownFormatting(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

export function splitColumns(text: string): string[] {
  return text
    .split(/\t|\s{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** The line as a person reads it: no bullet, no sign of a Markdown heading, no asterisks. */
export function plainText(line: string): string {
  return stripMarkdownFormatting(line.trim().replace(/^#{1,6}\s+/, '').replace(BULLET_PREFIX_RE, ''));
}

const CJK = /[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/;

/** How wide the line is on the page, in Latin letters. */
export const lineWidth = (text: string): number =>
  Array.from(text).reduce((width, char) => width + (CJK.test(char) ? 2 : 1), 0);

/** The two halves of a line that the page broke. Chinese and Japanese have no space there. */
export function joinWrapped(start: string, end: string): string {
  const isTight = /[\u3000-\u9fff\uff00-\uffef]$/.test(start) && /^[\u3000-\u9fff\uff00-\uffef]/.test(end);
  return `${start}${isTight ? '' : ' '}${end}`;
}
