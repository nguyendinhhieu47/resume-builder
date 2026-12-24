/** Adds the rows of a CSV file one by one, and keeps account of those that were not added. */

import type { CsvRow, NewApplication, SkipReason } from './csv.ts';
import { failureOf } from './failure.ts';

export interface SkippedRow {
  row: number;
  /** `refused`: the server did not take it. `notReached`: the import stopped before it was added. */
  reason: SkipReason | 'refused' | 'notReached';
}

export interface ImportResult {
  added: number;
  skipped: SkippedRow[];
  /** What stopped the import, if something did. */
  stoppedBy: unknown;
}

export async function importRows(
  rows: readonly CsvRow[],
  create: (application: NewApplication) => Promise<unknown>,
): Promise<ImportResult> {
  const skipped: SkippedRow[] = [];
  let added = 0;
  for (const [index, { row, application }] of rows.entries()) {
    try {
      await create(application);
      added += 1;
    } catch (error) {
      const failure = failureOf(error);
      if (failure !== 'refused' && failure !== 'fault') {
        // The next rows would fail as well. Importing the file again skips what was added.
        const rest = rows.slice(index).map((item) => ({ row: item.row, reason: 'notReached' as const }));
        return { added, skipped: [...skipped, ...rest], stoppedBy: error };
      }
      skipped.push({ row, reason: 'refused' });
    }
  }
  return { added, skipped, stoppedBy: null };
}

/** 2, 3, 4, 7 as "2–4" and "7". The rows are in order. */
export function rowRanges(rows: readonly number[]): string[] {
  const ranges: Array<[first: number, last: number]> = [];
  for (const row of rows) {
    const range = ranges.at(-1);
    if (range && range[1] === row - 1) range[1] = row;
    else ranges.push([row, row]);
  }
  return ranges.map(([first, last]) => (first === last ? `${first}` : `${first}–${last}`));
}
