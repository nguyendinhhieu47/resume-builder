import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { JobApplication } from '@/contracts/job-tracker.contract';

import { applicationsToCsv, parseApplicationsCsv } from '../csv.ts';
import { MAX_NAME, MAX_SALARY } from '../form-values.ts';

const HEADER = 'Company,Position,Status,SalaryRange,JobURL,Notes';

const application = (extra: Partial<JobApplication>): JobApplication => ({
  id: 'a',
  company: 'Shopee',
  position: 'Backend Engineer',
  status: 'saved',
  contacts: [],
  createdAt: '',
  updatedAt: '',
  ...extra,
});

/** What the six columns of an application come back as. */
const roundTrip = (extra: Partial<JobApplication>) => {
  const { rows, skipped } = parseApplicationsCsv(applicationsToCsv([application(extra)]));
  assert.deepEqual(skipped, []);
  assert.equal(rows.length, 1);
  return rows[0].application;
};

describe('applicationsToCsv and parseApplicationsCsv', () => {
  it('bring back commas, quotes, line breaks and Vietnamese text', () => {
    const extra = {
      company: 'Công ty "Đất Việt", chi nhánh Huế',
      position: 'Kỹ sư phần mềm',
      status: 'interviewing' as const,
      salaryRange: '35–50 triệu, thưởng "tháng 13"',
      jobUrl: 'https://example.com/?a=1,2',
      notes: 'Vòng 1: xong\nVòng 2: 14:00 thứ Sáu\r\n\nHỏi về "cache", lương',
    };
    const row = roundTrip(extra);
    for (const [key, value] of Object.entries(extra)) assert.equal(row[key as keyof typeof row], value);
  });

  it('keep the header that earlier exports had', () => {
    assert.equal(applicationsToCsv([]).trim(), HEADER);
  });

  it('import what an earlier version exported', () => {
    const { rows } = parseApplicationsCsv(`${HEADER}\n"Tiki","Dev ""BE""","offer","","",""`);
    assert.deepEqual(rows.map((row) => row.application), [
      {
        company: 'Tiki',
        position: 'Dev "BE"',
        status: 'offer',
        salaryRange: null,
        jobUrl: null,
        notes: null,
        resumeId: null,
        coverLetterId: null,
        jobDescription: null,
        appliedAt: null,
        followUpAt: null,
      },
    ]);
  });

  it('never write a cell a spreadsheet would run, and bring the text back unchanged', () => {
    for (const notes of ['=1+1', '+84 912', '-', '@SUM(A1)', "'=1", "''+1", ' =1', '\t=1', "'quoted'", "it's"]) {
      const csv = applicationsToCsv([application({ notes })]);
      const cell = csv.slice(csv.lastIndexOf(',') + 1);
      assert.doesNotMatch(cell, /^"?\s*[=+\-@]/, notes);
      assert.equal(roundTrip({ notes }).notes, notes, notes);
    }
    const row = roundTrip({ company: '=cmd', position: '@home', salaryRange: '-5%' });
    assert.deepEqual([row.company, row.position, row.salaryRange], ['=cmd', '@home', '-5%']);
  });
});

describe('parseApplicationsCsv', () => {
  it('names the rows without a company or a position', () => {
    const { rows, skipped } = parseApplicationsCsv(`${HEADER}\nTiki,\n,Dev\n  ,Dev\nVNG,Dev\nonly`);
    assert.deepEqual(rows.map((item) => [item.row, item.application.company]), [[5, 'VNG']]);
    assert.deepEqual(skipped, [2, 3, 4, 6].map((row) => ({ row, reason: 'missing' })));
  });

  it('numbers rows as a spreadsheet does: blank lines count, line breaks in a cell do not', () => {
    const { rows, skipped } = parseApplicationsCsv(`${HEADER}\r\n\r\nVNG,Dev,,,,"a\r\nb"\r\n  \r\n,,,,,\r\nFPT,Dev\r\n`);
    assert.deepEqual(rows.map((item) => item.row), [3, 6]);
    assert.deepEqual(skipped, []);
  });

  it('names the rows with a text the server cannot hold, and keeps those at the limit', () => {
    const line = (company: number, position: number, salary: number) =>
      `${'c'.repeat(company)},${'p'.repeat(position)},saved,${'s'.repeat(salary)}`;
    const { rows, skipped } = parseApplicationsCsv(
      [
        HEADER,
        line(MAX_NAME, MAX_NAME, MAX_SALARY),
        line(MAX_NAME + 1, 1, 1),
        line(1, MAX_NAME + 1, 1),
        line(1, 1, MAX_SALARY + 1),
      ].join('\n'),
    );
    assert.deepEqual(rows.map((item) => item.row), [2]);
    assert.deepEqual(skipped, [
      { row: 3, reason: 'companyTooLong' },
      { row: 4, reason: 'positionTooLong' },
      { row: 5, reason: 'salaryTooLong' },
    ]);
  });

  it('adds nothing when an export is imported again', () => {
    const items = [
      application({ notes: 'Vòng 1\r\nVòng 2 ', salaryRange: ' 30 tr', jobUrl: '' }),
      application({ id: 'b', company: '=cmd', notes: "'quoted'" }),
      application({ id: 'c', company: '=cmd', notes: "'quoted'" }),
    ];
    const { rows, skipped } = parseApplicationsCsv(applicationsToCsv(items), items);
    assert.deepEqual(rows, []);
    assert.deepEqual(skipped, [2, 3, 4].map((row) => ({ row, reason: 'duplicate' })));
  });

  it('adds a row that differs in any column, and one of two equal rows', () => {
    const items = [application({ notes: 'x' })];
    const { rows, skipped } = parseApplicationsCsv(
      `${HEADER}\nShopee,Backend Engineer,saved,,,x\nShopee,Backend Engineer,offer,,,x\nShopee,Backend Engineer,offer,,,x`,
      items,
    );
    assert.deepEqual(rows.map((item) => item.row), [3]);
    assert.deepEqual(skipped.map((item) => item.row), [2, 4]);
  });

  it('reads a file that separates with semicolons, by its header', () => {
    const { rows } = parseApplicationsCsv(
      `\uFEFF${HEADER.replaceAll(',', ';')}\nVNG;Dev;offer;"30; 40";https://a.b;"một, hai"`,
    );
    const { company, position, status, salaryRange, notes } = rows[0].application;
    assert.deepEqual([company, position, status, salaryRange, notes], ['VNG', 'Dev', 'offer', '30; 40', 'một, hai']);
    // The rows do not decide it.
    assert.equal(parseApplicationsCsv(`${HEADER}\nA;B;C;D;E;F;G;H,Dev`).rows[0].application.company, 'A;B;C;D;E;F;G;H');
  });

  it('turns an unknown status into saved, and reads a known one in any case', () => {
    const { rows } = parseApplicationsCsv(`${HEADER}\nA,Dev,hired\nB,Dev,\nC,Dev, Offer `);
    assert.deepEqual(rows.map((row) => row.application.status), ['saved', 'saved', 'offer']);
  });

  it('gives nothing for an empty file or a header alone', () => {
    for (const text of ['', '\uFEFF', '\n\n', HEADER, `${HEADER}\n`]) {
      assert.deepEqual(parseApplicationsCsv(text), { rows: [], skipped: [] });
    }
  });

  it('ignores a byte order mark', () => {
    assert.equal(parseApplicationsCsv(`\uFEFF${HEADER}\nVNG,Dev`).rows.length, 1);
  });

  it('keeps the text of a quote that never closes', () => {
    const { rows } = parseApplicationsCsv(`${HEADER}\nVNG,Dev,saved,,,"half`);
    assert.equal(rows[0].application.notes, 'half');
  });
});
