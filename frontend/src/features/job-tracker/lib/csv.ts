/**
 * Applications as a CSV file and back. The columns and their order are those of every earlier
 * export: Company, Position, Status, SalaryRange, JobURL, Notes. The first line is the header.
 */

import type { JobApplication } from '@/contracts/job-tracker.contract';
import type { NewJobApplication } from '@/lib/workspace-store';

import { isJobStage } from './board.ts';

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

/** The cells of a CSV text; a quoted cell may hold commas, doubled quotes and line breaks. */
function readRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let isQuoted = false;

  const endCell = () => {
    row.push(cell);
    cell = '';
  };
  const endRow = () => {
    endCell();
    if (row.some((value) => value.trim())) rows.push(row);
    row = [];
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
    } else if (char === ',') endCell();
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      endRow();
    } else cell += char;
  }
  endRow();
  return rows;
}

/** `skipped` counts the rows that name no company or no position. */
export function parseApplicationsCsv(text: string): { rows: NewApplication[]; skipped: number } {
  const [, ...lines] = readRows(text.replace(/^\uFEFF/, ''));
  const rows: NewApplication[] = [];

  for (const line of lines) {
    const [company, position, status, salaryRange, jobUrl, notes] = HEADER.map((_, i) => fromCell(line[i]));
    if (!company.trim() || !position.trim()) continue;
    const stage = status.trim().toLowerCase();
    rows.push({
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
    });
  }
  return { rows, skipped: lines.length - rows.length };
}
