/**
 * @file text-lines.ts
 * @description The lines of an extracted CV, and what is found inside one: bullets, columns, addresses.
 */

import { isPageChromeLine } from './pdf-layout.ts';

export const BULLET_PREFIX_RE = /^(?:[-•●▪◦*▸–—]|\d+[.)])\s+/;

export const EMAIL_SEARCH_RE =
  /[A-Za-z0-9][A-Za-z0-9._'+\-]*@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}/;

export const URL_SEARCH_RE = /(?:https?:\/\/|www\.)[^\s<>()|]+/gi;

export function normalizeInputLines(rawText: string): string[] {
  return rawText
    .replace(/\u200B|\uFEFF/g, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+$/g, ''))
    .filter((line) => !isPageChromeLine(line));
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
    .split(/\s{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
}
