/**
 * @file entry-lines.ts
 * @description The heading of an entry, and the bullets and lines under it.
 */

import { parseDateRange } from './date-range.ts';
import { BULLET_PREFIX_RE, splitColumns, stripMarkdownFormatting, URL_SEARCH_RE } from './text-lines.ts';

export function splitRoleAndOrg(headerText: string): { primary: string; secondary: string } {
  const clean = stripMarkdownFormatting(headerText)
    .replace(/^#{1,6}\s+/, '')
    .trim();

  const cols = splitColumns(clean);
  if (cols.length >= 2) {
    return { primary: cols[0], secondary: cols.slice(1).join(' · ') };
  }

  for (const sep of [' — ', ' – ', ' | ', ' @ ', ' - ', ' tại ', ' at ']) {
    const idx = clean.indexOf(sep);
    if (idx > 0) {
      return {
        primary: clean.slice(0, idx).trim(),
        secondary: clean.slice(idx + sep.length).trim(),
      };
    }
  }
  const commaIdx = clean.indexOf(',');
  if (commaIdx > 0) {
    return {
      primary: clean.slice(0, commaIdx).trim(),
      secondary: clean.slice(commaIdx + 1).trim(),
    };
  }
  return { primary: clean, secondary: '' };
}

function looksLikeNewProjectLine(line: string): boolean {
  if (/^###\s+/.test(line)) return true;
  if (URL_SEARCH_RE.test(line)) {
    URL_SEARCH_RE.lastIndex = 0;
    return true;
  }
  return false;
}

export function collectBulletLines(
  lines: string[],
  startIndex: number,
  options?: { stopOnProjectUrl?: boolean }
): {
  highlights: string[];
  descriptionLines: string[];
  nextIndex: number;
} {
  const highlights: string[] = [];
  const descriptionLines: string[] = [];
  let i = startIndex;

  while (i < lines.length) {
    const raw = lines[i].trim();
    if (!raw) {
      i++;
      if (i < lines.length) {
        const peek = lines[i].trim();
        if (/^###\s+/.test(peek) || parseDateRange(peek)) {
          break;
        }
      }
      continue;
    }

    if (/^###\s+/.test(raw) || parseDateRange(raw)) {
      break;
    }
    if (options?.stopOnProjectUrl && highlights.length > 0 && looksLikeNewProjectLine(raw)) {
      break;
    }

    if (BULLET_PREFIX_RE.test(raw)) {
      highlights.push(stripMarkdownFormatting(raw.replace(BULLET_PREFIX_RE, '')));
    } else if (highlights.length > 0) {
      const prevHighlight = highlights[highlights.length - 1];
      const prevCompleted = /[.!?]$/.test(prevHighlight);
      // Stop if previous bullet ended as a complete sentence AND next line looks like a standalone entry header
      if (prevCompleted && (splitColumns(raw).length >= 2 || /^[\p{Lu}][^.:!?]{2,55}$/u.test(raw))) {
        break;
      }
      highlights[highlights.length - 1] = `${prevHighlight} ${stripMarkdownFormatting(raw)}`;
    } else {
      descriptionLines.push(stripMarkdownFormatting(raw));
    }
    i++;
  }

  return { highlights, descriptionLines, nextIndex: i };
}
