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
import { parseEducationSection, parseExperienceSection, parseVolunteerSection } from './parse-entries.ts';
import { parseHeaderLines } from './parse-header.ts';
import {
  parseAwardsSection,
  parseCertificationsSection,
  parseInterestsSection,
  parseLanguagesSection,
  parseReferencesSection,
  parseSkillsSection,
} from './parse-lists.ts';
import { parseProjectsSection } from './parse-projects.ts';
import { reviewImportedCv } from './review-import.ts';
import type { SectionKind } from './section-aliases.ts';
import { detectHeading } from './section-headings.ts';
import { normalizeInputLines, stripMarkdownFormatting } from './text-lines.ts';

export function parseResumeText(
  rawText: string,
  rawOptions?: {
    fallbackTitle?: string;
    sourceFormat?: 'pdf' | 'docx' | 'markdown' | 'text';
    links?: readonly string[];
  }
): ImportedCvDraft {
  const options = rawOptions && {
    ...rawOptions,
    fallbackTitle: rawOptions.fallbackTitle && cleanText(rawOptions.fallbackTitle),
    links: rawOptions.links?.map(cleanText),
  };
  const lines = joinBrokenPeriods(normalizeInputLines(cleanText(rawText)));
  const nonEmptyCount = lines.filter((l) => l.trim().length > 0).length;
  if (nonEmptyCount === 0) {
    throw new CvImportError('EMPTY_TEXT', 'Resume text is empty');
  }

  const headerLines: string[] = [];
  const sectionBuckets = new Map<SectionKind, string[]>();
  let currentSection: SectionKind | null = null;

  for (const line of lines) {
    const heading = detectHeading(line);
    if (heading) {
      currentSection = heading;
      if (!sectionBuckets.has(heading)) {
        sectionBuckets.set(heading, []);
      }
      continue;
    }
    if (currentSection === null) {
      headerLines.push(line);
    } else {
      sectionBuckets.get(currentSection)!.push(line);
    }
  }

  const header = parseHeaderLines(headerLines, options?.links);
  const warnings: string[] = [];
  const detectedLanguage = detectCvLanguage(rawText);

  let summary = (sectionBuckets.get('summary') || [])
    .map((l) => stripMarkdownFormatting(l))
    .filter(Boolean)
    .join('\n')
    .trim();

  const objective = (sectionBuckets.get('objective') || [])
    .map((l) => stripMarkdownFormatting(l))
    .filter(Boolean)
    .join('\n')
    .trim();

  if (!summary && header.extraSummary) {
    summary = header.extraSummary;
  }

  if (sectionBuckets.size === 0) {
    warnings.push('low_structure');
    const fallbackBody = lines
      .map((l) => stripMarkdownFormatting(l).trim())
      .filter(Boolean)
      .join('\n');
    if (fallbackBody) {
      summary = fallbackBody;
    }
  }

  const content = sanitizeImportedCvContent({
    personalInfo: {
      fullName: header.fullName,
      title: header.title,
      email: header.email,
      phone: header.phone,
      location: header.location,
      website: header.website,
      summary,
      objective,
    },
    profiles: header.profiles,
    experience: parseExperienceSection(sectionBuckets.get('experience') || []),
    education: parseEducationSection(sectionBuckets.get('education') || []),
    skills: parseSkillsSection(sectionBuckets.get('skills') || []),
    projects: parseProjectsSection(sectionBuckets.get('projects') || []),
    languages: parseLanguagesSection(sectionBuckets.get('languages') || []),
    certifications: parseCertificationsSection(sectionBuckets.get('certifications') || []),
    awards: parseAwardsSection(sectionBuckets.get('awards') || []),
    volunteer: parseVolunteerSection(sectionBuckets.get('volunteer') || []),
    interests: parseInterestsSection(
      sectionBuckets.get('interests') || [],
      getDocumentPdfLabels(detectedLanguage).interests ?? ''
    ),
    references: parseReferencesSection(sectionBuckets.get('references') || []),
  });

  const review = reviewImportedCv(content, lines, {
    isHeading: (line) => detectHeading(line) !== null,
  });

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
  };
}
