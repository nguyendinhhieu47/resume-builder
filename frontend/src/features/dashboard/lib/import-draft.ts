import type { CvContent } from '../../../contracts/cv.contract.ts';
import { CvImportError, type CvImportErrorCode, type ImportedCvDraft } from '../../../lib/cv-import/normalize-cv.ts';
import { parseJsonResume } from '../../../lib/cv-import/parse-json.ts';
import { parseResumeText } from '../../../lib/cv-import/parse-text.ts';

/** The database holds 200 characters, of the title and of the slug made from it plus a suffix. */
export const IMPORT_TITLE_MAX = 190;

/** The API refuses a larger request body; the rest of the request needs some of its 2 MiB. */
const IMPORT_MAX_BYTES = 2 * 1024 * 1024 - 64 * 1024;

const ERROR_KEY_BY_CODE: Record<CvImportErrorCode, string> = {
  FILE_TOO_LARGE: 'importErrorTooLarge',
  UNSUPPORTED_FORMAT: 'importErrorUnsupported',
  INVALID_JSON: 'importErrorInvalidJson',
  PDF_EMPTY_TEXT: 'importErrorPdfEmpty',
  DOCX_INVALID: 'importErrorDocx',
  EMPTY_TEXT: 'importErrorEmpty',
};

/** The message for a file or a text that could not be read. */
export function importErrorKey(error: unknown): string {
  // Anything else is the reader giving up: a damaged or locked file.
  return error instanceof CvImportError ? ERROR_KEY_BY_CODE[error.code] : 'importErrorUnreadable';
}

export function readPastedCv(text: string): ImportedCvDraft {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) return parseJsonResume(trimmed);
  return parseResumeText(trimmed, { sourceFormat: 'text' });
}

export function clipTitle(title: string): string {
  let clipped = '';
  // By code point, so that no character is cut in half.
  for (const char of title) {
    if (clipped.length + char.length > IMPORT_TITLE_MAX) break;
    clipped += char;
  }
  return clipped;
}

/** Lines that no section took, which the person can choose to keep. */
export function leftoverLines({ warnings, review }: ImportedCvDraft): string[] {
  // Without any structure all of the text is in the summary already.
  return warnings.includes('low_structure') ? [] : (review?.notImported ?? []);
}

export function prepareImportedDraft(draft: ImportedCvDraft, keepLeftovers: boolean): ImportedCvDraft {
  const lines = leftoverLines(draft);
  if (!keepLeftovers || lines.length === 0) return draft;
  const summary = [draft.content.personalInfo.summary?.trim(), lines.join('\n')].filter(Boolean).join('\n\n');
  return {
    ...draft,
    content: { ...draft.content, personalInfo: { ...draft.content.personalInfo, summary } },
  };
}

export function isImportTooLarge({ content, designConfig, title }: ImportedCvDraft): boolean {
  const body = JSON.stringify({ title, designConfig, content });
  return new TextEncoder().encode(body).length > IMPORT_MAX_BYTES;
}

export interface ImportSection {
  /** The message that counts the section. */
  key: string;
  count: number;
  preview: string;
}

function section(key: string, names: string[]): ImportSection {
  const clean = names.map((name) => name.trim()).filter(Boolean);
  const preview = clean.slice(0, 3).join(' · ') + (clean.length > 3 ? '…' : '');
  return { key, count: names.length, preview };
}

export function importSections(content: CvContent): ImportSection[] {
  return [
    section('importCountExp', content.experience.map((x) => x.company || x.position)),
    section('importCountEdu', content.education.map((x) => x.institution || x.degree)),
    section('importCountSkills', content.skills.map((x) => x.name || (x.keywords ?? []).slice(0, 3).join(', '))),
    section('importCountProjects', content.projects.map((x) => x.name)),
    section('importCountLanguages', (content.languages ?? []).map((x) => x.language)),
    section('importCountCerts', (content.certifications ?? []).map((x) => x.title)),
    section('importCountAwards', (content.awards ?? []).map((x) => x.title)),
  ].filter((item) => item.count > 0);
}
