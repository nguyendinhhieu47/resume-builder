/**
 * @file parse-entries.ts
 * @description Sections whose entries have a period: jobs, volunteering and schools.
 */

import type { EducationEntry, ExperienceEntry, VolunteerEntry } from '../../contracts/cv.contract.ts';
import { collectBulletLines, splitRoleAndOrg } from './entry-lines.ts';
import { parseDateRange } from './date-range.ts';
import { BULLET_PREFIX_RE, splitColumns, stripMarkdownFormatting } from './text-lines.ts';

const DEGREE_KEYWORD_RE =
  /\b(?:bachelor|master|doctor|ph\.?d|b\.?s\.?c?|b\.?a\.?|m\.?s\.?c?|m\.?a\.?|m\.?b\.?a|associate|diploma|engineer|cử nhân|kỹ sư|thạc sĩ|tiến sĩ|cao đẳng|bằng)\b/i;

const INSTITUTION_KEYWORD_RE =
  /\b(?:university|college|institute|academy|school|polytechnic|đại học|học viện|cao đẳng|trường)\b/i;

export function parseExperienceSection(lines: string[]): ExperienceEntry[] {
  const entries: ExperienceEntry[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    const isSubheading = /^###\s+/.test(line);
    const dateInfo = parseDateRange(line);

    if (isSubheading || dateInfo) {
      let headerLine = line.replace(/^###\s+/, '');
      let parsedDate = dateInfo;

      // Case 1: `### Position — Company` followed by date line
      if (!parsedDate && i + 1 < lines.length) {
        const nextDate = parseDateRange(lines[i + 1].trim());
        if (nextDate) {
          parsedDate = nextDate;
          if (nextDate.withoutDate) {
            headerLine = `${headerLine}  ${nextDate.withoutDate}`;
          }
          i++;
        }
      }

      const bodyHeader = parsedDate ? parsedDate.withoutDate || headerLine : headerLine;
      const splitHead = splitRoleAndOrg(bodyHeader);
      const primary = splitHead.primary;
      let secondary = splitHead.secondary;
      let location = '';

      // Case 2: EzCV 2-line entry (`Position  2025-06-01 – Present` followed by `Company  Location`)
      if (!secondary && i + 1 < lines.length) {
        const nextLine = lines[i + 1].trim();
        if (
          nextLine &&
          !BULLET_PREFIX_RE.test(nextLine) &&
          !/^###\s+/.test(nextLine) &&
          !parseDateRange(nextLine)
        ) {
          const cols = splitColumns(stripMarkdownFormatting(nextLine));
          if (cols.length >= 2) {
            secondary = cols[0];
            location = cols.slice(1).join(' · ');
            i++;
          } else if (nextLine.length <= 72 && !/[.!?]$/.test(nextLine)) {
            secondary = stripMarkdownFormatting(nextLine);
            i++;
          }
        }
      }

      const { highlights, descriptionLines, nextIndex } = collectBulletLines(lines, i + 1);
      if (!secondary && descriptionLines.length > 0) {
        secondary = descriptionLines.shift() || '';
      }

      // Check if secondary has trailing location separated by `  ` or ` | `
      const secCols = splitColumns(secondary);
      if (secCols.length >= 2 && !location) {
        secondary = secCols[0];
        location = secCols.slice(1).join(' · ');
      }

      entries.push({
        id: crypto.randomUUID(),
        company: secondary || primary,
        position: secondary ? primary : 'Role',
        ...(location ? { location } : {}),
        startDate: parsedDate?.startDate || '',
        endDate: parsedDate ? parsedDate.endDate : null,
        isCurrentRole: parsedDate ? parsedDate.isCurrentRole : false,
        highlights: [...descriptionLines, ...highlights].filter(Boolean),
        hidden: false,
      });
      i = nextIndex;
      continue;
    }

    // 2-line header where line 1 is text and line 2 has the date range
    if (i + 1 < lines.length && parseDateRange(lines[i + 1].trim())) {
      const nextDate = parseDateRange(lines[i + 1].trim())!;
      const { primary, secondary } = splitRoleAndOrg(
        nextDate.withoutDate ? `${line}  ${nextDate.withoutDate}` : line
      );
      const { highlights, descriptionLines, nextIndex } = collectBulletLines(lines, i + 2);
      entries.push({
        id: crypto.randomUUID(),
        company: secondary || primary,
        position: secondary ? primary : 'Role',
        startDate: nextDate.startDate,
        endDate: nextDate.endDate,
        isCurrentRole: nextDate.isCurrentRole,
        highlights: [...descriptionLines, ...highlights].filter(Boolean),
        hidden: false,
      });
      i = nextIndex;
      continue;
    }

    const { primary, secondary } = splitRoleAndOrg(line);
    const { highlights, descriptionLines, nextIndex } = collectBulletLines(lines, i + 1);
    entries.push({
      id: crypto.randomUUID(),
      company: secondary || primary,
      position: secondary ? primary : '',
      startDate: '',
      endDate: null,
      isCurrentRole: false,
      highlights: [...descriptionLines, ...highlights].filter(Boolean),
      hidden: false,
    });
    i = nextIndex;
  }

  return entries;
}

export function parseVolunteerSection(lines: string[]): VolunteerEntry[] {
  return parseExperienceSection(lines).map((exp) => ({
    id: crypto.randomUUID(),
    organization: exp.company,
    position: exp.position,
    ...(exp.location ? { location: exp.location } : {}),
    startDate: exp.startDate,
    endDate: exp.endDate,
    isCurrentRole: exp.isCurrentRole,
    highlights: exp.highlights,
    hidden: false,
  }));
}

function splitDegreeAndField(raw: string): { degree: string; field: string } {
  const clean = raw.trim();
  const inMatch = clean.match(/^(.+?)\s+(?:in|chuyên ngành|ngành)\s+(.+)$/i);
  if (inMatch) {
    return { degree: inMatch[1].trim(), field: inMatch[2].trim() };
  }
  const commaIdx = clean.indexOf(',');
  if (commaIdx > 0) {
    return {
      degree: clean.slice(0, commaIdx).trim(),
      field: clean.slice(commaIdx + 1).trim(),
    };
  }
  return { degree: clean, field: '' };
}

export function parseEducationSection(lines: string[]): EducationEntry[] {
  const entries: EducationEntry[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    const isSubheading = /^###\s+/.test(line);
    let dateInfo = parseDateRange(line);
    let headerText = dateInfo ? dateInfo.withoutDate : line.replace(/^###\s+/, '');

    // Extract second line if it carries the date range OR institution/GPA companion row
    let companionCols: string[] = [];
    if (i + 1 < lines.length) {
      const nextRaw = lines[i + 1].trim();
      const nextDate = parseDateRange(nextRaw);
      if (nextDate && (!dateInfo || isSubheading)) {
        dateInfo = nextDate;
        if (nextDate.withoutDate) {
          headerText = `${headerText}  ${nextDate.withoutDate}`;
        }
        i++;
      } else if (
        dateInfo &&
        nextRaw &&
        !BULLET_PREFIX_RE.test(nextRaw) &&
        !/^###\s+/.test(nextRaw) &&
        !nextDate
      ) {
        companionCols = splitColumns(stripMarkdownFormatting(nextRaw));
        i++;
      }
    }

    const gpaRe =
      /(?:GPA|Điểm TB|CGPA)\s*[:：]?\s*([0-9]+(?:[.,][0-9]+)?(?:\s*\/\s*[0-9]+(?:[.,][0-9]+)?)?)/i;

    let gpa: string | undefined;
    const extractGpaFromText = (s: string) => {
      const m = s.match(gpaRe);
      if (!m) return s;
      if (!gpa) gpa = m[1].replace(/\s+/g, '');
      return s.replace(m[0], '').replace(/^[·|,:\s]+|[·|,:\s]+$/g, '').trim();
    };

    const cleanHeader = extractGpaFromText(headerText);
    const cleanedCompanion = companionCols.map(extractGpaFromText).filter(Boolean);

    const { highlights, descriptionLines, nextIndex } = collectBulletLines(lines, i + 1);

    let segA = cleanHeader;
    let segB = '';
    if (cleanedCompanion.length > 0) {
      segB = cleanedCompanion.join(' · ');
    } else {
      const split = splitRoleAndOrg(cleanHeader);
      segA = split.primary;
      segB = split.secondary;
      if (!segB && descriptionLines.length > 0) {
        segB = descriptionLines.shift() || '';
      }
    }

    let institution = segA;
    let degreeRaw = segB;

    // Smart swap: if segA looks like a degree (e.g. "Bachelor of Science, IT") and segB is a school ("Nha Trang University")
    if (
      segA &&
      segB &&
      ((DEGREE_KEYWORD_RE.test(segA) && !INSTITUTION_KEYWORD_RE.test(segA)) ||
        (INSTITUTION_KEYWORD_RE.test(segB) && !INSTITUTION_KEYWORD_RE.test(segA)))
    ) {
      institution = segB;
      degreeRaw = segA;
    }

    const { degree, field } = splitDegreeAndField(degreeRaw);

    const remainingNotes: string[] = [];
    for (const note of [...descriptionLines, ...highlights]) {
      const cleanedNote = extractGpaFromText(note);
      if (cleanedNote) remainingNotes.push(cleanedNote);
    }

    entries.push({
      id: crypto.randomUUID(),
      institution: institution || cleanHeader,
      degree: degree || 'Degree',
      field,
      startDate: dateInfo?.startDate || '',
      endDate: dateInfo ? dateInfo.endDate : null,
      ...(gpa ? { gpa } : {}),
      highlights: remainingNotes,
      hidden: false,
    });
    i = nextIndex;
  }

  return entries;
}
