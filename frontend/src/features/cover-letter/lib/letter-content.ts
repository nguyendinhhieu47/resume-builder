/** Pure changes to a letter's content and design. */

import type { CoverLetterContent, CoverLetterDetail } from '@/contracts/cover-letter.contract';
import type { CvContent, DesignConfig } from '@/contracts/cv.contract';

/** The look of a new letter. */
export const DEFAULT_LETTER_DESIGN: DesignConfig = {
  paperSize: 'a4',
  fontFamily: 'serif',
  fontSize: 10.5,
  lineHeight: 0.65,
  primaryColor: '#1e293b',
  marginMm: 20,
  sidebarPosition: 'left',
};

export function withDesign(design: DesignConfig | undefined, patch: Partial<DesignConfig>): DesignConfig {
  return { ...DEFAULT_LETTER_DESIGN, ...design, ...patch };
}

/** For an updater of the whole letter. */
export function withContent(
  letter: CoverLetterDetail,
  patch: Partial<CoverLetterContent>,
): CoverLetterDetail {
  return { ...letter, content: { ...letter.content, ...patch } };
}

export function removeParagraph(paragraphs: string[], index: number): string[] {
  return paragraphs.filter((_, i) => i !== index);
}

/** At `index`, or at the end when the letter has become shorter. */
export function insertParagraph(paragraphs: string[], index: number, text: string): string[] {
  return [...paragraphs.slice(0, index), text, ...paragraphs.slice(index)];
}

/** The paragraphs of a plain text, which blank lines separate. */
export function splitParagraphs(text: string): string[] {
  return text
    .split(/\r?\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

/** The sender as the CV has it; what the CV leaves empty stays. */
export function senderFromCv(
  sender: CoverLetterContent['sender'],
  person: Partial<CvContent['personalInfo']>,
): CoverLetterContent['sender'] {
  return {
    fullName: person.fullName || sender.fullName,
    title: person.title || sender.title,
    email: person.email || sender.email,
    phone: person.phone || sender.phone,
    location: person.location || sender.location,
    website: person.website || person.linkedin || sender.website,
  };
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** Takes a change back, field by field, except where a field was edited after it. */
export function undoChange<T extends object>(now: T, after: T, before: T): T {
  const undone = { ...now };
  for (const key of new Set([...Object.keys(after), ...Object.keys(before)]) as Set<keyof T>) {
    if (JSON.stringify(now[key]) === JSON.stringify(after[key])) undone[key] = before[key];
  }
  return undone;
}

/** For the Word export, which is an HTML page. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (character) => ENTITIES[character]);
}
