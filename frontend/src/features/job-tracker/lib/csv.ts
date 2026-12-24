/**
 * Applications as a CSV file and back. The columns and their order are those of every earlier
 * export: Company, Position, Status, SalaryRange, JobURL, Notes. The first line is the header.
 */

import type { JobApplication } from '@/contracts/job-tracker.contract';
import type { NewJobApplication } from '@/lib/workspace-store';

import { isJobStage } from './board.ts';
import { MAX_NAME, MAX_SALARY } from './form-values.ts';

export type NewApplication = NewJobApplication;

const HEADER = ['Company', 'Position', 'Status', 'SalaryRange', 'JobURL', 'Notes'];

/** Spreadsheets run a cell that starts like this as a formula. Leading quotes count, so that
    the one added on export is always the one taken off on import. */
const FORMULA_START = /^[\s']*[=+\-@]/;
const ESCAPED_FORMULA_START = /^'[\s']*[=+\-@]/;

function toCell(value: string | null | undefined): string {
  const text = value ?? '';
  const safe = FORMULA_START.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

function fromCell(cell: string | undefined): string {
  const text = cell ?? '';
  return ESCAPED_FORMULA_START.test(text) ? text.slice(1) : text;
}

export function applicationsToCsv(items: JobApplication[]): string {
  const rows = items.map((item) =>
    [item.company, item.position, item.status, item.salaryRange, item.jobUrl, item.notes]
      .map(toCell)
      .join(','),
  );
  return [HEADER.join(','), ...rows].join('\n');
}

/** Excel writes semicolons where the comma is the decimal sign. The header decides. */
function separatorOf(text: string): ',' | ';' {
  const [header] = text.trimStart().split(/[\r\n]/, 1);
  return header.split(';').length > header.split(',').length ? ';' : ',';
}

interface Line {
  /** As a spreadsheet numbers it: blank lines count, line breaks inside a cell do not. */
  row: number;
  cells: string[];
}

/** The lines that are not blank. A quoted cell may hold separators, doubled quotes and line breaks. */
function readLines(text: string): Line[] {
  const separator = separatorOf(text);
  const lines: Line[] = [];
  let row = 1;
  let cells: string[] = [];
  let cell = '';
  let isQuoted = false;

  const endCell = () => {
    cells.push(cell);
    cell = '';
  };
  const endLine = () => {
    endCell();
    if (cells.some((value) => value.trim())) lines.push({ row, cells });
    cells = [];
    row += 1;
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (isQuoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else isQuoted = false;
    } else if (char === '"' && !cell.trim()) {
      cell = '';
      isQuoted = true;
    } else if (char === separator) endCell();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      endLine();
    } else cell += char;
  }
  endLine();
  return lines;
}

export type SkipReason = 'missing' | 'companyTooLong' | 'positionTooLong' | 'salaryTooLong' | 'duplicate';

export interface CsvRow {
  row: number;
  application: NewApplication;
}

export interface ParsedCsv {
  rows: CsvRow[];
  skipped: Array<{ row: number; reason: SkipReason }>;
}

/** The six columns as one text, equal for applications that a CSV file cannot tell apart. */
function identityOf(item: NewApplication): string {
  const columns = [item.company, item.position, item.status, item.salaryRange, item.jobUrl, item.notes];
  return JSON.stringify(columns.map((value) => (value ?? '').replace(/\r\n?/g, '\n').trim()));
}

/** The database counts characters, not UTF-16 units. */
const isLonger = (text: string, max: number) => text.length > max && [...text].length > max;

/** Rows equal to one of the `existing` applications, or to an earlier row, are skipped. */
export function parseApplicationsCsv(text: string, existing: readonly JobApplication[] = []): ParsedCsv {
  const [, ...lines] = readLines(text.replace(/^\uFEFF/, ''));
  const known = new Set(existing.map(identityOf));
  const rows: CsvRow[] = [];
  const skipped: ParsedCsv['skipped'] = [];

  for (const { row, cells } of lines) {
    const [company, position, status, salaryRange, jobUrl, notes] = HEADER.map((_, i) => fromCell(cells[i]));
    const stage = status.trim().toLowerCase();
    const application: NewApplication = {
      company: company.trim(),
      position: position.trim(),
      status: isJobStage(stage) ? stage : 'saved',
      salaryRange: salaryRange.trim() || null,
      jobUrl: jobUrl.trim() || null,
      notes: notes.trim() ? notes : null,
      resumeId: null,
      coverLetterId: null,
      jobDescription: null,
      appliedAt: null,
      followUpAt: null,
    };
    const identity = identityOf(application);
    const reason = skipReason(application) ?? (known.has(identity) ? 'duplicate' : null);
    if (reason) {
      skipped.push({ row, reason });
      continue;
    }
    known.add(identity);
    rows.push({ row, application });
  }
  return { rows, skipped };
}

function skipReason({ company, position, salaryRange }: NewApplication): SkipReason | null {
  if (!company || !position) return 'missing';
  if (isLonger(company, MAX_NAME)) return 'companyTooLong';
  if (isLonger(position, MAX_NAME)) return 'positionTooLong';
  if (isLonger(salaryRange ?? '', MAX_SALARY)) return 'salaryTooLong';
  return null;
}
