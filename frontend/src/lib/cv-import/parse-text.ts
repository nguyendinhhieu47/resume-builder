/**
 * @file parse-text.ts
 * @description Reads the text of a CV (PDF, DOCX, Markdown or plain) into the sections of EzCV:
 * finds the headings, gives each section to its parser and reviews what was left over.
 */

import { getDocumentPdfLabels } from '../pdf-engine/pdf-labels.ts';
import { joinBrokenPeriods } from './date-range.ts';
import {
  cleanText,
  CvImportError,
  detectCvLanguage,
  sanitizeImportedCvContent,
  type ImportedCvDraft,
} from './normalize-cv.ts';
import { isTableHeader, joinHeaderCells } from './field-labels.ts';
import { parseEducationSection, parseExperienceSection, parseVolunteerSection } from './parse-entries.ts';
import { parseHeaderLines } from './parse-header.ts';
import { parseLanguagesSection, withoutKnownLevel } from './parse-languages.ts';
import {
  parseAwardsSection,
  parseCertificationsSection,
  parseInterestsSection,
  parseReferencesSection,
  parseSkillsSection,
} from './parse-lists.ts';
import { parseProjectsSection } from './parse-projects.ts';
import { reviewImportedCv } from './review-import.ts';
import type { SectionKind } from './section-aliases.ts';
import { findHeadings } from './section-headings.ts';
import { normalizeInputLines, plainText, stripMarkdownFormatting } from './text-lines.ts';

interface CvSections {
  /** What stands above the first heading. */
  top: string[];
  sections: Map<SectionKind, string[]>;
  /** The headings that nobody knows, and what stands under them. */
  unknown: string[];
  /** The lines under a known heading, for the review. The top is accounted for word by word. */
  text: string[];
  /** The rows under the names of columns: which cell is what is a guess, so the person looks at them. */
  tables: string[];
}

function splitSections(lines: readonly string[]): CvSections {
  const result: CvSections = { top: [], sections: new Map(), unknown: [], text: [], tables: [] };
  let current: SectionKind | 'unknown' | null = null;
  let isInTable = false;
  findHeadings(lines).forEach((role, index) => {
    const line = lines[index];
    if (role === 'title') return;
    if (role !== null) {
      current = role;
      isInTable = false;
      if (role === 'unknown') result.unknown.push(plainText(line));
      else if (!result.sections.has(role)) result.sections.set(role, []);
      return;
    }
    if (current === 'unknown') {
      result.unknown.push(plainText(line));
      return;
    }
    if (current === null) {
      result.top.push(line);
      return;
    }
    if (isTableHeader(line)) {
      isInTable = true;
      return;
    }
    if (isInTable) result.tables.push(plainText(line));
    if (current !== 'contact') result.text.push(line);
    result.sections.get(current)?.push(line);
  });
  return result;
}

const readText = (lines: readonly string[]): string =>
  lines.map((line) => stripMarkdownFormatting(line.replace(/^\s*#{1,6}\s+/, ''))).filter(Boolean).join('\n').trim();

export function parseResumeText(
  rawText: string,
  rawOptions?: {
    fallbackTitle?: string;
    sourceFormat?: 'pdf' | 'docx' | 'markdown' | 'text';
    links?: readonly string[];
    /** What stood beside the page numbers of a PDF: listed when the CV does not have it. */
    margins?: readonly string[];
  }
): ImportedCvDraft {
  const options = rawOptions && {
    ...rawOptions,
    fallbackTitle: rawOptions.fallbackTitle && cleanText(rawOptions.fallbackTitle),
    links: rawOptions.links?.map(cleanText),
  };
  const lines = joinHeaderCells(joinBrokenPeriods(normalizeInputLines(cleanText(rawText))));
  const nonEmptyCount = lines.filter((l) => l.trim().length > 0).length;
  if (nonEmptyCount === 0) {
    throw new CvImportError('EMPTY_TEXT', 'Resume text is empty');
  }

  const { top, sections: sectionBuckets, unknown, text, tables } = splitSections(lines);
  const linesOf = (kind: SectionKind) => sectionBuckets.get(kind) ?? [];

  const header = parseHeaderLines(top, linesOf('contact'), options?.links);
  const warnings: string[] = [];
  const detectedLanguage = detectCvLanguage(rawText);

  let summary = readText(linesOf('summary'));
  const unplaced = [...header.unplaced];
  if (!summary) summary = header.narrative.join(' ');
  else unplaced.push(...header.narrative);

  if ([...sectionBuckets.keys()].every((kind) => kind === 'contact')) {
    warnings.push('low_structure');
    summary = readText(lines);
  }

  const languages = parseLanguagesSection(linesOf('languages'));
  const content = sanitizeImportedCvContent({
    personalInfo: {
      fullName: header.fullName,
      title: header.title,
      email: header.email,
      phone: header.phone,
      location: header.location,
      website: header.website,
      dateOfBirth: header.dateOfBirth,
      gender: header.gender,
      summary,
      objective: readText(linesOf('objective')),
    },
    profiles: header.profiles,
    experience: parseExperienceSection(linesOf('experience')),
    education: parseEducationSection(linesOf('education')),
    skills: parseSkillsSection(linesOf('skills')),
    projects: parseProjectsSection(linesOf('projects')),
    languages,
    certifications: parseCertificationsSection(linesOf('certifications')),
    awards: parseAwardsSection(linesOf('awards')),
    volunteer: parseVolunteerSection(linesOf('volunteer')),
    interests: parseInterestsSection(
      linesOf('interests'),
      getDocumentPdfLabels(detectedLanguage).interests ?? ''
    ),
    references: parseReferencesSection(linesOf('references')),
  });

  const review = reviewImportedCv(content, [...text, ...(options?.margins ?? []).map(cleanText)], { unplaced: [...unplaced, ...unknown, ...tables] });

  const title =
    (content.personalInfo.fullName ? `${content.personalInfo.fullName} CV` : '') ||
    options?.fallbackTitle ||
    'Imported CV';

  return {
    title,
    templateId: 'harvard-ats-clean',
    designConfig: {
      paperSize: 'a4',
      fontSize: 10.5,
      lineHeight: 0.62,
      marginMm: 16,
      documentLanguage: detectedLanguage,
    },
    content,
    sourceFormat: options?.sourceFormat || 'text',
    detectedLanguage,
    warnings,
    review,
    languagesWithoutLevel: withoutKnownLevel(languages),
  };
}
