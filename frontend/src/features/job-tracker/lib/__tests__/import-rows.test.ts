import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ApiError } from '../../../../lib/api-client.ts';
import type { CsvRow } from '../csv.ts';
import { importRows, rowRanges } from '../import-rows.ts';

const rows = [2, 3, 5].map((row) => ({ row, application: { company: `c${row}` } }) as CsvRow);

describe('importRows', () => {
  it('carries on after a row the server did not take, and names it', async () => {
    for (const status of [400, 500]) {
      const sent: string[] = [];
      const result = await importRows(rows, async ({ company }) => {
        sent.push(company);
        if (company === 'c3') throw new ApiError(status, 'X', '');
      });
      assert.deepEqual(sent, ['c2', 'c3', 'c5']);
      assert.deepEqual(result, { added: 2, skipped: [{ row: 3, reason: 'refused' }], stoppedBy: null });
    }
  });

  it('stops where every further row would fail too, and names what was not added', async () => {
    const errors = [
      new TypeError('Failed to fetch'),
      new ApiError(403, 'GUEST_QUOTA_EXCEEDED', ''),
      new ApiError(401, 'X', ''),
      new ApiError(503, 'X', ''),
    ];
    for (const error of errors) {
      let count = 0;
      const result = await importRows(rows, async () => {
        count += 1;
        if (count === 2) throw error;
      });
      assert.equal(count, 2);
      assert.deepEqual(result, {
        added: 1,
        skipped: [
          { row: 3, reason: 'notReached' },
          { row: 5, reason: 'notReached' },
        ],
        stoppedBy: error,
      });
    }
  });
});

describe('rowRanges', () => {
  it('joins rows that follow each other', () => {
    assert.deepEqual(rowRanges([2, 3, 4, 7, 9, 10]), ['2–4', '7', '9–10']);
    assert.deepEqual(rowRanges([]), []);
  });
});
